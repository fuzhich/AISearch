import { z } from 'zod';
import type { Settings } from '../../shared/storage';
import { chatCompletion } from '../llm/chat';
import { stripCodeFence } from '../intent/schema';

export interface PlannedSearch {
  query: string;
  limit: number;
}

export interface SearchPlan {
  searches: PlannedSearch[];
  fallbackQuery?: string;
  reason?: string;
}

const MIN_LIMIT = 3;

const planSchema = z.object({
  searches: z
    .array(z.object({ query: z.string(), limit: z.number().optional() }))
    .default([]),
  fallbackQuery: z.string().optional(),
  reason: z.string().optional(),
});

const PLAN_SYSTEM_PROMPT = `你是搜索检索规划器。根据用户查询与意图，制定多轮检索计划（只输出 JSON）。
规则：
1. 把用户需求拆成 1 到 N 个子查询（N 由用户消息给出），简单问题只用 1 个子查询，不需要为了多而多。
2. 每个子查询给出建议保留条数 limit（3 到上限之间）。
3. 可选给出一个 fallbackQuery：当多轮检索结果总体过少（覆盖不足）时使用。
4. 子查询必须是可直接交给搜索引擎的独立查询，不要包含"搜索""帮我查"等字样；不要重复同一查询。
只输出 JSON：{"searches":[{"query":"...","limit":8}],"fallbackQuery":"...","reason":"一句话"}`;

export function buildPlanPrompt(
  query: string,
  intentLabel: string,
  maxRounds: number,
  maxPerRound: number,
): string {
  return `用户查询：${query}\n意图：${intentLabel}\n最多允许 ${maxRounds} 个子查询，每个子查询最多保留 ${maxPerRound} 条结果。`;
}

export function clampSearchPlan(plan: SearchPlan, maxRounds: number, maxPerRound: number): SearchPlan {
  const roundsCap = Math.max(1, Math.min(3, Math.floor(maxRounds) || 1));
  const perRoundCap = Math.max(MIN_LIMIT, Math.min(15, Math.floor(maxPerRound) || 10));
  const seen = new Set<string>();
  const searches: PlannedSearch[] = [];

  for (const item of plan.searches) {
    const query = item.query.trim();
    if (!query || seen.has(query)) continue;
    seen.add(query);
    const rawLimit = Number.isFinite(item.limit) ? Math.round(item.limit) : perRoundCap;
    const limit = Math.max(MIN_LIMIT, Math.min(perRoundCap, rawLimit));
    searches.push({ query, limit });
    if (searches.length >= roundsCap) break;
  }

  const fallback = plan.fallbackQuery?.trim();
  return {
    searches,
    fallbackQuery: fallback && !seen.has(fallback) ? fallback : undefined,
    reason: plan.reason,
  };
}

export function parseSearchPlan(raw: string, maxRounds: number, maxPerRound: number): SearchPlan {
  const parsed = planSchema.parse(JSON.parse(stripCodeFence(raw)));
  const plan = clampSearchPlan(
    {
      searches: parsed.searches.map((item) => ({
        query: item.query,
        limit: item.limit ?? maxPerRound,
      })),
      fallbackQuery: parsed.fallbackQuery,
      reason: parsed.reason,
    },
    maxRounds,
    maxPerRound,
  );
  if (plan.searches.length === 0) throw new Error('检索计划为空');
  return plan;
}

export async function planSearches(
  settings: Settings,
  query: string,
  intentLabel: string,
  maxRounds: number,
  maxPerRound: number,
): Promise<SearchPlan> {
  try {
    const content = await chatCompletion(
      settings,
      [
        { role: 'system', content: PLAN_SYSTEM_PROMPT },
        { role: 'user', content: buildPlanPrompt(query, intentLabel, maxRounds, maxPerRound) },
      ],
      400,
    );
    return parseSearchPlan(content, maxRounds, maxPerRound);
  } catch (error) {
    console.warn('[AISearch] 检索规划失败，回退单次检索:', error);
    return { searches: [{ query, limit: maxPerRound }] };
  }
}
