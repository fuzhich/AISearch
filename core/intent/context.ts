import type { Intent } from '../types';

export interface SearchRecord {
  query: string;
  effectiveQuery: string;
  intent: Intent;
  timestamp: number;
  /** 被 LLM 检索选用的累计次数（重要度信号） */
  useCount?: number;
  /** 最近一次被选用的时间 */
  lastUsedAt?: number;
}

/** 从新→旧的记忆记录中选出作为上下文的记录（去重），按旧→新返回 */
export function selectContextRecords(records: SearchRecord[], limit = 5): SearchRecord[] {
  const seen = new Set<string>();
  const selected: SearchRecord[] = [];
  for (const record of records) {
    const query = record.effectiveQuery.trim();
    if (!query || seen.has(query)) continue;
    seen.add(query);
    selected.push(record);
    if (selected.length >= limit) break;
  }
  return selected.reverse();
}

/** 同 selectContextRecords，但只返回查询文本（旧→新） */
export function selectContextQueries(records: SearchRecord[], limit = 5): string[] {
  return selectContextRecords(records, limit).map((record) => record.effectiveQuery.trim());
}
