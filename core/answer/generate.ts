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
  /** 图片/视频封面的可访问地址，供多模态模型查看 */
  imageUrl?: string;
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
  materialTitles: string[];
}

const MAX_HISTORY_TURNS = 3;
const MAX_HISTORY_ANSWER_CHARS = 320;
const MAX_MATERIAL_EXCERPT_CHARS = 200;

const ANSWER_SYSTEM_PROMPT = `你是 AISearch 的 AI 搜索助手。回答时可以综合使用：用户选中的资料（可能附带图片）、最近的对话历史、本次搜索结果。
要求：
1. 只使用给定材料中的信息；信息不足时直接说明（如"根据现有来源，暂无法确认…"），绝不编造。
2. 资料使用要克制：只有本次消息确实附带了资料、且问题与资料直接相关时才使用资料。如果本次没有附带任何资料，绝不要提及资料库或资料内容；如果附带了资料但问题与它无关，也忽略它，不要为了"用上资料"而强行关联。
3. 如果消息中附带了资料图片，请结合图片内容识别与回答（如识别图中的人物、作品、物体）；无法查看图片时如实说明，不要猜测。用户指代资料（"这个""这张""他是谁"）时，必须基于资料回答，并说明内容来自资料库。
4. 引用本次搜索结果时用方括号编号标注，如 [1]、[2][3]；引用用户选中的资料时用「资料库：标题」标注。历史消息里出现的编号引用已失效，不要复用。
5. 中文回答，120-220 字，最多 3 个短段落，不要使用 Markdown 标题或列表符号。
6. 基于问题与回答，给出 2-3 个用户可能继续追问的简短问题（每条不超过 18 字）。
只输出 JSON：{"answer":"回答正文","followUps":["问题1","问题2"],"confidence":0到1的小数}。不要在 JSON 前后输出任何其他文字；如果无法输出 JSON，就只输出纯文本答案，绝不能同时输出文本和 JSON。`;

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
  return `以下资料与本次问题相关（已由检索从用户资料库中筛选）；仅在回答确实需要时引用，无关内容不要提及：\n${lines.join('\n')}`;
}

export function buildAnswerPrompt(query: string, sources: AnswerSource[], profile = ''): string {
  const sourceText = sources
    .map((item) => `[${item.index}] ${item.title}（${item.source}）\n${item.excerpt}`)
    .join('\n\n');
  const profileText = profile.trim()
    ? `用户长期关注（仅用于理解语境，不要编造无关内容）：\n${profile.trim()}\n\n`
    : '';
  return `${profileText}用户问题：${query}\n\n本次搜索结果：\n${sourceText || '（本次没有进行网络搜索。请基于用户资料、对话历史与常识简洁回答；不要编造具体数据或来源编号）'}`;
}

function parseAnswerEnvelope(text: string): { answer: string; followUps: string[] } | null {
  try {
    const parsed = answerSchema.parse(JSON.parse(text));
    const followUps = (parsed.followUps ?? [])
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 3);
    return { answer: parsed.answer.trim(), followUps };
  } catch {
    return null;
  }
}

/** 找出文本中所有成对的 JSON 对象片段（感知字符串内的括号） */
function findJsonBlocks(text: string): { start: number; end: number; block: string }[] {
  const blocks: { start: number; end: number; block: string }[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escape = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      if (escape) escape = false;
      else if (char === '\\') escape = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      if (depth > 0) inString = true;
      continue;
    }
    if (char === '{') {
      if (depth === 0) start = index;
      depth += 1;
    } else if (char === '}' && depth > 0) {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        blocks.push({ start, end: index + 1, block: text.slice(start, index + 1) });
        start = -1;
      }
    }
  }
  return blocks;
}

export function parseAnswerText(raw: string): { answer: string; followUps: string[] } {
  const trimmed = stripCodeFence(raw).trim();

  // 1) 整段就是 JSON 信封
  const direct = parseAnswerEnvelope(trimmed);
  if (direct) return direct;

  // 2) 文本中夹带 JSON（模型常见：先输出正文，再附 JSON）
  const blocks = findJsonBlocks(trimmed);
  for (const item of blocks) {
    const parsed = parseAnswerEnvelope(item.block);
    if (parsed) return parsed;
  }

  // 3) 纯文本兜底：剥掉无效的 JSON 残留，只保留正文
  let text = trimmed;
  for (const item of [...blocks].reverse()) {
    text = text.slice(0, item.start) + text.slice(item.end);
  }
  const strayIndex = text.search(/\{\s*"answer"/);
  if (strayIndex >= 0) text = text.slice(0, strayIndex);
  text = text.trim();

  if (!text) throw new Error('回答解析失败：未找到有效内容');
  return { answer: text.slice(0, 800), followUps: [] };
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
  const materialsText = buildMaterialsMessage(materials);
  const materialImages = materials
    .map((material) => material.imageUrl)
    .filter((url): url is string => typeof url === 'string' && /^https?:\/\//.test(url))
    .slice(0, 2);

  function buildMessages(includeImages: boolean): ChatMessage[] {
    const messages: ChatMessage[] = [{ role: 'system', content: ANSWER_SYSTEM_PROMPT }];

    if (materials.length > 0) {
      if (includeImages && materialImages.length > 0) {
        messages.push({
          role: 'user',
          content: [
            {
              type: 'text',
              text: `${materialsText}\n\n（资料库附带了图片，请结合图片内容回答；如果无法查看图片，请如实说明。）`,
            },
            ...materialImages.map((url) => ({ type: 'image_url' as const, image_url: { url } })),
          ],
        });
      } else {
        messages.push({ role: 'user', content: materialsText });
      }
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
    return messages;
  }

  let content: string;
  try {
    content = await chatCompletion(settings, buildMessages(materialImages.length > 0), 800);
  } catch (error) {
    if (materialImages.length === 0) throw error;
    console.warn('[AISearch] 图片输入失败，回退纯文本回答:', error);
    content = await chatCompletion(settings, buildMessages(false), 800);
  }
  const { answer, followUps } = parseAnswerText(content);
  return {
    answer,
    followUps,
    sources: sources.map(({ index, title, url, source }) => ({ index, title, url, source })),
    materialsUsed: materials.length,
    materialTitles: materials.map((material) => material.title),
  };
}
