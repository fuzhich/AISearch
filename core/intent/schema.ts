import { z } from 'zod';
import { INTENTS, type Intent, type IntentResult } from '../types';

const INTENT_ALIASES: Record<string, Intent> = {
  文章: 'article',
  图片: 'image',
  视频: 'video',
  音乐: 'audio',
  音频: 'audio',
  歌曲: 'audio',
  地图: 'map',
  地点: 'map',
  导航: 'map',
  数据: 'data',
  图表: 'data',
  统计: 'data',
  网站: 'site',
  特定网站: 'site',
  下载: 'download',
  下载资源: 'download',
};

const rawIntentSchema = z.object({
  intent: z.string(),
  confidence: z.number().min(0).max(1).optional(),
  reason: z.string().optional(),
  rewrittenQuery: z.string().optional(),
  usedContext: z.boolean().optional(),
  usedMemoryIds: z.array(z.number()).optional(),
  usedMaterialIds: z.array(z.number()).optional(),
  answerable: z.boolean().optional(),
  needsSearch: z.boolean().optional(),
});

export function normalizeIntent(value: string): Intent | null {
  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();
  if ((INTENTS as string[]).includes(lower)) return lower as Intent;
  return INTENT_ALIASES[trimmed] ?? null;
}

export function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const body = fenced?.[1];
  return body ? body.trim() : trimmed;
}

export function parseLlmIntent(rawText: string): IntentResult {
  const json = JSON.parse(stripCodeFence(rawText));
  const parsed = rawIntentSchema.parse(json);
  const intent = normalizeIntent(parsed.intent);
  if (!intent) throw new Error(`无法识别的意图: ${parsed.intent}`);
  const rewrittenQuery = parsed.rewrittenQuery?.trim();
  const usedMemoryIds = (parsed.usedMemoryIds ?? []).filter(
    (id) => Number.isInteger(id) && id > 0,
  );
  const usedMaterialIds = (parsed.usedMaterialIds ?? []).filter(
    (id) => Number.isInteger(id) && id > 0,
  );
  return {
    intent,
    confidence: parsed.confidence ?? 0.7,
    source: 'llm',
    reason: parsed.reason,
    rewrittenQuery: rewrittenQuery || undefined,
    usedContext: parsed.usedContext ?? false,
    usedMemoryIds: usedMemoryIds.length > 0 ? usedMemoryIds : undefined,
    usedMaterialIds: usedMaterialIds.length > 0 ? usedMaterialIds : undefined,
    answerable: parsed.answerable ?? false,
    needsSearch: parsed.needsSearch ?? true,
  };
}
