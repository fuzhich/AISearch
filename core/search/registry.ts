import type { Intent, SearchResult } from '../types';
import type { SearchBackend } from './types';
import { mergeItems } from './merge';
import { bingBackend } from './adapters/bing';
import { bingImagesBackend } from './adapters/bing-images';
import { bilibiliBackend } from './adapters/bilibili';
import { pexelsBackend } from './adapters/pexels';
import { deepseekSearchBackend } from './adapters/deepseek-search';
import { audiusBackend } from './adapters/audius';
import { amapBackend } from './adapters/amap';
import { demoBackend } from './adapters/demo';

const BACKENDS: SearchBackend[] = [
  bingBackend,
  bingImagesBackend,
  bilibiliBackend,
  pexelsBackend,
  deepseekSearchBackend,
  audiusBackend,
  amapBackend,
  demoBackend,
];

export async function searchByIntent(query: string, intent: Intent): Promise<SearchResult> {
  const candidates = BACKENDS.filter(
    (backend) => backend.supportedIntents.includes(intent) && (!backend.test || backend.test(query)),
  );

  const errors: SearchResult['errors'] = [];
  const groups = await Promise.all(
    candidates.map(async (backend) => {
      try {
        return await backend.search(query, intent);
      } catch (error) {
        errors.push({
          backend: backend.id,
          message: error instanceof Error ? error.message : String(error),
        });
        return [];
      }
    }),
  );

  return { items: mergeItems(groups), errors };
}
