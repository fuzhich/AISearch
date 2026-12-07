import { browser } from 'wxt/browser';
import type { SearchRecord } from '../core/intent/context';

const MEMORY_KEY = 'searchMemory';
const IMAGE_KEY = 'savedImages';
const PROFILE_KEY = 'memoryProfile';
const MAX_RECORDS = 30;
const MAX_IMAGES = 20;
const DEDUPE_WINDOW_MS = 15_000;

export type { SearchRecord };

export interface ImageMemory {
  id: string;
  imageUrl: string;
  thumbnailUrl?: string;
  pageUrl: string;
  title: string;
  source: string;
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
  await browser.storage.local.remove([MEMORY_KEY, IMAGE_KEY]);
}

export async function getImageMemories(): Promise<ImageMemory[]> {
  const stored = await browser.storage.local.get(IMAGE_KEY);
  const memories = stored[IMAGE_KEY];
  return Array.isArray(memories) ? (memories as ImageMemory[]) : [];
}

export async function addImageMemory(
  input: Omit<ImageMemory, 'id' | 'timestamp'>,
): Promise<{ memory: ImageMemory; created: boolean }> {
  const memories = await getImageMemories();
  const existing = memories.find((memory) => memory.imageUrl === input.imageUrl);
  if (existing) return { memory: existing, created: false };

  const memory: ImageMemory = {
    ...input,
    id: crypto.randomUUID(),
    timestamp: Date.now(),
  };
  await browser.storage.local.set({
    [IMAGE_KEY]: [memory, ...memories].slice(0, MAX_IMAGES),
  });
  return { memory, created: true };
}

export async function deleteImageMemory(id: string): Promise<void> {
  const memories = await getImageMemories();
  await browser.storage.local.set({
    [IMAGE_KEY]: memories.filter((memory) => memory.id !== id),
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
