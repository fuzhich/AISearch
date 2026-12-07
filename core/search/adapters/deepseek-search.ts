import type { ArticleItem } from '../../types';
import type { SearchBackend } from '../types';
import { getSettings } from '../../../shared/storage';

interface DeepSeekSearchResult {
  title?: string;
  url?: string;
  snippet?: string;
  summary?: string;
  content?: string;
  site_name?: string | null;
}

interface DeepSeekSearchResponse {
  results?: DeepSeekSearchResult[];
}

export const deepseekSearchBackend: SearchBackend = {
  id: 'deepseek-search',
  label: 'DeepSeek 搜索',
  supportedIntents: ['article', 'audio', 'map'],
  async search(query) {
    const settings = await getSettings();
    if (
      settings.provider !== 'deepseek' ||
      !settings.deepseekSearchEnabled ||
      !settings.apiKey.trim()
    ) {
      return [];
    }

    const response = await fetch(resolveDeepSeekSearchEndpoint(settings.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey.trim()}`,
      },
      body: JSON.stringify({ query: query.slice(0, 128), count: 10 }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`DeepSeek 搜索失败: HTTP ${response.status}`);
    return mapDeepSeekSearchResults(await response.json());
  },
};

export function resolveDeepSeekSearchEndpoint(baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '') || 'https://api.deepseek.com';
  return base.endsWith('/v1') ? `${base}/tools/search` : `${base}/v1/tools/search`;
}

export function mapDeepSeekSearchResults(payload: unknown): ArticleItem[] {
  const data = payload as DeepSeekSearchResponse | null;
  const results = Array.isArray(data?.results) ? data.results : [];
  const items: ArticleItem[] = [];

  for (const result of results) {
    const title = result.title?.trim();
    const url = result.url?.trim();
    if (!title || !url || !/^https?:\/\//.test(url)) continue;

    const excerpt = (result.summary ?? result.snippet ?? result.content ?? '').trim();
    items.push({
      intent: 'article',
      id: `deepseek-${url}`,
      title,
      url,
      source: result.site_name?.trim() || 'DeepSeek 搜索',
      excerpt: excerpt ? excerpt.slice(0, 300) : undefined,
    });
  }

  return items;
}
