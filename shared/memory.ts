import { browser } from 'wxt/browser';
import type { SearchRecord } from '../core/intent/context';

const MEMORY_KEY = 'searchMemory';
const MAX_RECORDS = 30;

export type { SearchRecord };

export async function getMemory(): Promise<SearchRecord[]> {
  const stored = await browser.storage.local.get(MEMORY_KEY);
  const records = stored[MEMORY_KEY];
  return Array.isArray(records) ? (records as SearchRecord[]) : [];
}

export async function addMemory(record: SearchRecord): Promise<void> {
  const records = await getMemory();
  await browser.storage.local.set({ [MEMORY_KEY]: [record, ...records].slice(0, MAX_RECORDS) });
}

export async function updateMemory(
  timestamp: number,
  patch: Partial<Pick<SearchRecord, 'query' | 'effectiveQuery' | 'intent'>>,
): Promise<void> {
  const records = await getMemory();
  const next = records.map((record) => (record.timestamp === timestamp ? { ...record, ...patch } : record));
  await browser.storage.local.set({ [MEMORY_KEY]: next });
}

export async function deleteMemory(timestamp: number): Promise<void> {
  const records = await getMemory();
  await browser.storage.local.set({
    [MEMORY_KEY]: records.filter((record) => record.timestamp !== timestamp),
  });
}

export async function clearMemory(): Promise<void> {
  await browser.storage.local.remove(MEMORY_KEY);
}
