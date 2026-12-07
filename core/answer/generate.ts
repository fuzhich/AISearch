import { z } from 'zod';
import type { ArticleItem, ContentItem } from '../types';
import type { Settings } from '../../shared/storage';
import { chatCompletion, type ChatContentPart, type ChatMessage } from '../llm/chat';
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
const MAX_MATERIAL_IMAGES = 3;

const ANSWER_SYSTEM_PROMPT = `你是 AISearch 的 AI 搜索助手，在浏览器扩展的对话页里和用户聊天。用户消息可能附带图片或文字片段，它们就是对话内容本身的一部分，像聊天里直接发图、贴笔记一样自然理解即可。
要求：
1. 只使用本次对话中实际出现的信息（附带的图片、文字片段、对话历史、检索来源）；信息不足时直接说明（如"根据现有信息，暂无法确认…"），绝不编造。
2. 不要提及"资料库""收藏""系统提供的资料"等字样，也不要说明内容"来自资料库"——把附带内容当成对话里自然而然的东西，直接回答问题。
3. 用户消息附带图片时，直接看图作答（识别人物、作品、物体、场景等）；无法查看图片时如实说明，不要猜测。
4. 引用本次检索来源时用方括号编号标注，如 [1]、[2][3]；历史消息里出现的编号引用已失效，不要复用。使用用户附带的图片或文字片段时不需要标注任何来源。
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

/** 非图片资料整理成对话里的附件说明（不含"资料库"话术） */
export function buildMaterialsText(materials: AnswerMaterial[]): string {
  const lines = materials.map((material) => {
    const excerpt = material.excerpt?.trim();
    return excerpt
      ? `- ${material.title}（${material.source}）：${excerpt.slice(0, MAX_MATERIAL_EXCERPT_CHARS)}`
      : `- ${material.title}（${material.source}）`;
  });
  return `用户附上了以下文字片段：\n${lines.join('\n')}`;
}

function materialImageUrl(material: AnswerMaterial): string | null {
  return typeof material.imageUrl === 'string' && /^https?:\/\//.test(material.imageUrl)
    ? material.imageUrl
    : null;
}

export function buildAnswerPrompt(query: string, sources: AnswerSource[], profile = ''): string {
  const sourceText = sources
    .map((item) => `[${item.index}] ${item.title}（${item.source}）\n${item.excerpt}`)
    .join('\n\n');
  const profileText = profile.trim()
    ? `用户长期关注（仅用于理解语境，不要编造无关内容）：\n${profile.trim()}\n\n`
    : '';
  return `${profileText}用户问题：${query}\n\n本次搜索结果：\n${sourceText || '（本次没有进行网络搜索。请基于对话内容与常识简洁回答；不要编造具体数据或来源编号）'}`;
}

/** 把附件与当前问题合并成同一条用户消息：图片与问题交错出现，贴近聊天原生体验 */
export function buildUserMessage(
  query: string,
  sources: AnswerSource[],
  materials: AnswerMaterial[],
  profile = '',
  includeImages = true,
): string | ChatContentPart[] {
  const imageMaterials = includeImages
    ? materials.filter((material) => materialImageUrl(material)).slice(0, MAX_MATERIAL_IMAGES)
    : [];
  const attached = new Set(imageMaterials);
  const textMaterials = materials.filter((material) => !attached.has(material));
  const textBlock = textMaterials.length > 0 ? buildMaterialsText(textMaterials) : '';
  const promptText = buildAnswerPrompt(query, sources, profile);

  if (imageMaterials.length === 0) {
    return textBlock ? `${textBlock}\n\n${promptText}` : promptText;
  }

  const parts: ChatContentPart[] = [];
  for (const material of imageMaterials) {
    parts.push({ type: 'text', text: `用户附了图片「${material.title}」（${material.source}）：` });
    parts.push({ type: 'image_url', image_url: { url: materialImageUrl(material)! } });
  }
  if (textBlock) parts.push({ type: 'text', text: textBlock });
  parts.push({ type: 'text', text: promptText });
  return parts;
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
  const hasImages = materials.some((material) => materialImageUrl(material) !== null);

  function buildMessages(includeImages: boolean): ChatMessage[] {
    const messages: ChatMessage[] = [{ role: 'system', content: ANSWER_SYSTEM_PROMPT }];

    for (const turn of history) {
      messages.push({ role: 'user', content: turn.query });
      messages.push({
        role: 'assistant',
        content: turn.answer.replace(/\[\d+\]/g, '').slice(0, MAX_HISTORY_ANSWER_CHARS),
      });
    }

    messages.push({
      role: 'user',
      content: buildUserMessage(query, sources, materials, options.profile ?? '', includeImages),
    });
    return messages;
  }

  let content: string;
  try {
    content = await chatCompletion(settings, buildMessages(hasImages), 800);
  } catch (error) {
    if (!hasImages) throw error;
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
