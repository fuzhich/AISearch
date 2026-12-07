import { z } from 'zod';
import type { ArticleItem, ContentItem } from '../types';
import type { Settings } from '../../shared/storage';
import { chatCompletion } from '../llm/chat';
import { stripCodeFence } from '../intent/schema';

export interface AnswerSource {
  index: number;
  title: string;
  url: string;
  source: string;
  excerpt: string;
}

export interface AnswerResult {
  answer: string;
  followUps: string[];
  sources: { index: number; title: string; url: string; source: string }[];
}

const ANSWER_SYSTEM_PROMPT = `你是 AISearch 的 AI 搜索助手。请基于给定的搜索结果回答用户问题。
要求：
1. 只使用材料中的信息；信息不足时直接说明（如"根据现有来源，暂无法确认…"），绝不编造。
2. 引用来源时用方括号数字标注，如 [1]、[2][3]，编号对应给定来源。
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

export function buildAnswerPrompt(query: string, sources: AnswerSource[], profile = ''): string {
  const sourceText = sources
    .map((item) => `[${item.index}] ${item.title}（${item.source}）\n${item.excerpt}`)
    .join('\n\n');
  const profileText = profile.trim()
    ? `用户长期关注（仅用于理解语境，不要编造无关内容）：\n${profile.trim()}\n\n`
    : '';
  return `${profileText}用户问题：${query}\n\n搜索结果：\n${sourceText || '（无）'}`;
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
  profile = '',
): Promise<AnswerResult> {
  const sources = buildSources(items);
  if (sources.length === 0) throw new Error('没有可用于回答的来源');

  const content = await chatCompletion(
    settings,
    [
      { role: 'system', content: ANSWER_SYSTEM_PROMPT },
      { role: 'user', content: buildAnswerPrompt(query, sources, profile) },
    ],
    800,
  );

  const { answer, followUps } = parseAnswerText(content);
  return {
    answer,
    followUps,
    sources: sources.map(({ index, title, url, source }) => ({ index, title, url, source })),
  };
}
