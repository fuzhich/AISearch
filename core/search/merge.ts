import type { ContentItem } from '../types';

export function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = '';
    if (parsed.pathname.endsWith('/')) parsed.pathname = parsed.pathname.slice(0, -1);
    return parsed.toString().toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

export function mergeItems(groups: ContentItem[][], limit = 30): ContentItem[] {
  const seen = new Set<string>();
  const merged: ContentItem[] = [];
  for (const group of groups) {
    for (const item of group) {
      const key = normalizeUrl(item.url);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
      if (merged.length >= limit) return merged;
    }
  }
  return merged;
}
