import type { Intent } from '../types';

export interface SearchRecord {
  query: string;
  effectiveQuery: string;
  intent: Intent;
  timestamp: number;
}

/** 从新→旧的记忆记录中选出用于上下文的查询，按旧→新返回（去重、限制条数） */
export function selectContextQueries(records: SearchRecord[], limit = 5): string[] {
  const seen = new Set<string>();
  const queries: string[] = [];
  for (const record of records) {
    const query = record.effectiveQuery.trim();
    if (!query || seen.has(query)) continue;
    seen.add(query);
    queries.push(query);
    if (queries.length >= limit) break;
  }
  return queries.reverse();
}
