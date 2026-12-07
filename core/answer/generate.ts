import { z } from 'zod';
import type { ArticleItem, ContentItem } from '../types';
import type { Settings } from '../../shared/storage';
import { chatCompletion, type ChatMessage } from '../llm/chat';
import { stripCodeFence } from '../intent/schema';

export interface AnswerSource {
  index: number;
  title: string;
  url: string;
  source: string;
  excerpt: string;
}

export interface AnswerMaterial {
  title: string;
  source: string;
  url: string;
  excerpt?: string;
}

export interface ConversationTurn {
  query: string;
  answer: string;
}

export interface AnswerOptions {
  profile?: string;
  materials?: AnswerMaterial[];
  history?: ConversationTurn[];
}

export interface AnswerResult {
  answer: string;
  followUps: string[];
  sources: { index: number; title: string; url: string; source: string }[];
  materialsUsed: number;
}

const MAX_HISTORY_TURNS = 3;
const MAX_HISTORY_ANSWER_CHARS = 320;
const MAX_MATERIAL_EXCERPT_CHARS = 200;

const ANSWER_SYSTEM_PROMPT = `你是 AISearch 的 AI 搜索助手。回答时可以综合使用：用户选中的资料、最近的对话历史、本次搜索结果。
要求：
1. 只使用给定材料中的信息；信息不足时直接说明（如"根据现有来源，暂无法确认…"），绝不编造。
2. 引用本次搜索结果时用方括号编号标注，如 [1]、[2][3]；引用用户选中的资料时用「资料库：标题」标注。历史消息里出现的编号引用已失效，不要复用。
3. 中文回答，120-220 字，最多 3 个短段落，不要使用 Markdown 标题或列表符号。
4. 基于问题与回答，给出 2-3 个用户可能继续追问的简短问题（每条不超过 18 字）。
只输出 JSON：{"answer":"回答正文","followUps":["问题1","问题2"],"confidence":0到1的小数}`;

const answerSchema = z.object({
  answer: z.string().min(1),
  followUps: z.array(z.string()).optional(),
  confidence: z.number().min(0).max(1).optional(),
});

/** 从检索结果中挑选可用于回答的来源（仅文章类，最多 limit 条） */
export function buildSources(items: ContentItem[], limit = 6): AnswerSource[] {
  return items
    .filter((item): item is ArticleItem => item.intent === 'article')
    .slice(0, limit)
    .map((item, index) => ({
      index: index + 1,
      title: item.title,
      url: item.url,
      source: item.source,
      excerpt: (item.excerpt ?? '').slice(0, 300),
    }));
}

/** 把用户拖入聊天的资料整理成一条稳定的上下文消息（利于前缀缓存） */
export function buildMaterialsMessage(materials: AnswerMaterial[]): string {
  const lines = materials.map((material, index) => {
    const parts = [`资料${index + 1}：${material.title}`, `来源：${material.source}`];
    const excerpt = material.excerpt?.trim();
    if (excerpt) parts.push(`摘要：${excerpt.slice(0, MAX_MATERIAL_EXCERPT_CHARS)}`);
    parts.push(`链接：${material.url}`);
    return parts.join('｜');
  });
  return `以下是用户在资料库中选中的资料。回答问题时请优先参考这些资料，若与问题无关则忽略：\n${lines.join('\n')}`;
}

export function buildAnswerPrompt(query: string, sources: AnswerSource[], profile = ''): string {
  const sourceText = sources
    .map((item) => `[${item.index}] ${item.title}（${item.source}）\n${item.excerpt}`)
    .join('\n\n');
  const profileText = profile.trim()
    ? `用户长期关注（仅用于理解语境，不要编造无关内容）：\n${profile.trim()}\n\n`
    : '';
  return `${profileText}用户问题：${query}\n\n本次搜索结果：\n${sourceText || '（无搜索结果，请基于资料库或对话历史回答；信息不足时如实说明）'}`;
}

export function parseAnswerText(raw: string): { answer: string; followUps: string[] } {
  const parsed = answerSchema.parse(JSON.parse(stripCodeFence(raw)));
  const followUps = (parsed.followUps ?? [])
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 3);
  return { answer: parsed.answer.trim(), followUps };
}

export async function answerQuestion(
  settings: Settings,
  query: string,
  items: ContentItem[],
  options: AnswerOptions = {},
): Promise<AnswerResult> {
  const materials = (options.materials ?? []).slice(0, 6);
  const history = (options.history ?? []).slice(-MAX_HISTORY_TURNS);
  const sources = buildSources(items);
  if (sources.length === 0 && materials.length === 0) throw new Error('没有可用于回答的来源');

  const messages: ChatMessage[] = [{ role: 'system', content: ANSWER_SYSTEM_PROMPT }];

  if (materials.length > 0) {
    messages.push({ role: 'user', content: buildMaterialsMessage(materials) });
    messages.push({ role: 'assistant', content: '好的，我会在回答时优先参考这些资料。' });
  }

  for (const turn of history) {
    messages.push({ role: 'user', content: `（历史提问）${turn.query}` });
    messages.push({
      role: 'assistant',
      content: `（历史回答）${turn.answer.replace(/\[\d+\]/g, '').slice(0, MAX_HISTORY_ANSWER_CHARS)}`,
    });
  }

  messages.push({ role: 'user', content: buildAnswerPrompt(query, sources, options.profile ?? '') });

  const content = await chatCompletion(settings, messages, 800);
  const { answer, followUps } = parseAnswerText(content);
  return {
    answer,
    followUps,
    sources: sources.map(({ index, title, url, source }) => ({ index, title, url, source })),
    materialsUsed: materials.length,
  };
}
