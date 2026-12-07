import { browser } from 'wxt/browser';
import type { ContentItem } from '../core/types';
import type { SearchRecord } from '../core/intent/context';

const MEMORY_KEY = 'searchMemory';
const MATERIALS_KEY = 'materials';
const PROFILE_KEY = 'memoryProfile';
const PROFILE_UPDATED_KEY = 'profileUpdatedAt';
const MAX_RECORDS = 30;
const MAX_MATERIALS = 30;
const DEDUPE_WINDOW_MS = 15_000;

export type { SearchRecord };

export interface StoredMaterial {
  id: string;
  item: ContentItem;
  timestamp: number;
}

export async function getMemory(): Promise<SearchRecord[]> {
  const stored = await browser.storage.local.get(MEMORY_KEY);
  const records = stored[MEMORY_KEY];
  return Array.isArray(records) ? (records as SearchRecord[]) : [];
}

export async function addMemory(record: SearchRecord): Promise<boolean> {
  const records = await getMemory();
  const latest = records[0];
  if (
    latest &&
    latest.query === record.query &&
    latest.effectiveQuery === record.effectiveQuery &&
    Math.abs(record.timestamp - latest.timestamp) < DEDUPE_WINDOW_MS
  ) {
    return false;
  }
  await browser.storage.local.set({ [MEMORY_KEY]: [record, ...records].slice(0, MAX_RECORDS) });
  return true;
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
  await browser.storage.local.remove([MEMORY_KEY, MATERIALS_KEY]);
}

/** 记忆被 LLM 选用后累加使用次数（重要度信号） */
export async function touchMemories(timestamps: number[]): Promise<void> {
  if (timestamps.length === 0) return;
  const records = await getMemory();
  const selected = new Set(timestamps);
  const now = Date.now();
  const next = records.map((record) =>
    selected.has(record.timestamp)
      ? { ...record, useCount: (record.useCount ?? 0) + 1, lastUsedAt: now }
      : record,
  );
  await browser.storage.local.set({ [MEMORY_KEY]: next });
}

export async function getMaterials(): Promise<StoredMaterial[]> {
  const stored = await browser.storage.local.get(MATERIALS_KEY);
  const materials = stored[MATERIALS_KEY];
  return Array.isArray(materials) ? (materials as StoredMaterial[]) : [];
}

export async function addMaterial(
  item: ContentItem,
): Promise<{ material: StoredMaterial; created: boolean }> {
  const materials = await getMaterials();
  const existing = materials.find(
    (material) => material.item.url === item.url && material.item.intent === item.intent,
  );
  if (existing) return { material: existing, created: false };

  const material: StoredMaterial = {
    id: crypto.randomUUID(),
    item,
    timestamp: Date.now(),
  };
  await browser.storage.local.set({
    [MATERIALS_KEY]: [material, ...materials].slice(0, MAX_MATERIALS),
  });
  return { material, created: true };
}

export async function deleteMaterial(id: string): Promise<void> {
  const materials = await getMaterials();
  await browser.storage.local.set({
    [MATERIALS_KEY]: materials.filter((material) => material.id !== id),
  });
}

export async function getMemoryProfile(): Promise<string> {
  const stored = await browser.storage.local.get(PROFILE_KEY);
  return typeof stored[PROFILE_KEY] === 'string' ? stored[PROFILE_KEY] : '';
}

export async function saveMemoryProfile(profile: string): Promise<void> {
  await browser.storage.local.set({ [PROFILE_KEY]: profile });
}

export async function clearMemoryProfile(): Promise<void> {
  await browser.storage.local.remove(PROFILE_KEY);
}

export async function getProfileUpdatedAt(): Promise<number> {
  const stored = await browser.storage.local.get(PROFILE_UPDATED_KEY);
  const value = stored[PROFILE_UPDATED_KEY];
  return typeof value === 'number' ? value : 0;
}

export async function saveProfileUpdatedAt(timestamp: number): Promise<void> {
  await browser.storage.local.set({ [PROFILE_UPDATED_KEY]: timestamp });
}
