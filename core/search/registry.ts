import { browser } from 'wxt/browser';
import type { Intent, SearchResult } from '../types';
import type { SearchBackend } from './types';
import { mergeItems } from './merge';
import { enrichArticleImages } from './enrich';
import { getSettings } from '../../shared/storage';
import { bingBackend } from './adapters/bing';
import { bingImagesBackend } from './adapters/bing-images';
import { bilibiliBackend } from './adapters/bilibili';
import { pexelsBackend } from './adapters/pexels';
import { deepseekSearchBackend } from './adapters/deepseek-search';
import { audiusBackend } from './adapters/audius';
import { amapBackend } from './adapters/amap';
import { frankfurterBackend } from './adapters/frankfurter';
import { openMeteoBackend } from './adapters/open-meteo';
import { worldBankBackend } from './adapters/worldbank';
import { demoBackend } from './adapters/demo';

const BACKENDS: SearchBackend[] = [
  bingBackend,
  bingImagesBackend,
  bilibiliBackend,
  pexelsBackend,
  deepseekSearchBackend,
  audiusBackend,
  amapBackend,
  frankfurterBackend,
  openMeteoBackend,
  worldBankBackend,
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

  let items = mergeItems(groups);
  try {
    const settings = await getSettings();
    if (settings.articleImagesEnabled) {
      const granted = await browser.permissions.contains({ origins: ['<all_urls>'] });
      if (granted) items = await enrichArticleImages(items, 6);
    }
  } catch (error) {
    console.warn('[AISearch] 文章配图抓取失败:', error);
  }
  return { items, errors };
}
