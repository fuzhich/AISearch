import { browser } from 'wxt/browser';
import type { ContentItem } from '../core/types';
import type { SearchRecord } from '../core/intent/context';

const MEMORY_KEY = 'searchMemory';
const SESSION_MATERIALS_KEY = 'sessionMaterials';
const PROFILE_KEY = 'memoryProfile';
const PROFILE_UPDATED_KEY = 'profileUpdatedAt';
const MAX_RECORDS = 30;
const MAX_MATERIALS = 30;
const DEDUPE_WINDOW_MS = 15_000;

type SessionMaterialsMap = Record<string, StoredMaterial[]>;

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
  await browser.storage.local.remove([MEMORY_KEY, SESSION_MATERIALS_KEY, 'materials']);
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

async function readSessionMaterialsMap(): Promise<SessionMaterialsMap> {
  const stored = await browser.storage.local.get(SESSION_MATERIALS_KEY);
  const map = stored[SESSION_MATERIALS_KEY];
  if (!map || typeof map !== 'object' || Array.isArray(map)) return {};
  return map as SessionMaterialsMap;
}

/** 资料按会话隔离：每个会话拥有自己的资料库 */
export async function getSessionMaterials(sessionId: string): Promise<StoredMaterial[]> {
  if (!sessionId) return [];
  const map = await readSessionMaterialsMap();
  const list = map[sessionId];
  return Array.isArray(list) ? list : [];
}

export async function addSessionMaterial(
  sessionId: string,
  item: ContentItem,
): Promise<{ material: StoredMaterial; created: boolean }> {
  const map = await readSessionMaterialsMap();
  const list = Array.isArray(map[sessionId]) ? map[sessionId]! : [];
  const existing = list.find(
    (material) => material.item.url === item.url && material.item.intent === item.intent,
  );
  if (existing) return { material: existing, created: false };

  const material: StoredMaterial = {
    id: crypto.randomUUID(),
    item,
    timestamp: Date.now(),
  };
  map[sessionId] = [material, ...list].slice(0, MAX_MATERIALS);
  await browser.storage.local.set({ [SESSION_MATERIALS_KEY]: map });
  return { material, created: true };
}

export async function deleteSessionMaterial(sessionId: string, id: string): Promise<void> {
  const map = await readSessionMaterialsMap();
  const list = Array.isArray(map[sessionId]) ? map[sessionId]! : [];
  map[sessionId] = list.filter((material) => material.id !== id);
  await browser.storage.local.set({ [SESSION_MATERIALS_KEY]: map });
}

export async function removeSessionMaterials(sessionId: string): Promise<void> {
  const map = await readSessionMaterialsMap();
  if (!(sessionId in map)) return;
  delete map[sessionId];
  await browser.storage.local.set({ [SESSION_MATERIALS_KEY]: map });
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
