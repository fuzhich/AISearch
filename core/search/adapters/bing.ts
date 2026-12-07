import { parseHTML } from 'linkedom';
import type { ArticleItem } from '../../types';
import type { SearchBackend } from '../types';
import { decodeEntities, decodeBase64Url } from '../../../shared/html';

export const bingBackend: SearchBackend = {
  id: 'bing',
  label: 'Bing 网页',
  supportedIntents: ['article', 'audio', 'map'],
  async search(query) {
    const response = await fetch(
      `https://cn.bing.com/search?q=${encodeURIComponent(query)}&setlang=zh-Hans`,
      { headers: { Accept: 'text/html' }, signal: AbortSignal.timeout(12000) },
    );
    if (!response.ok) throw new Error(`Bing 请求失败: HTTP ${response.status}`);
    return parseBingResults(await response.text());
  },
};

export function parseBingResults(html: string): ArticleItem[] {
  const { document } = parseHTML(html);
  const items: ArticleItem[] = [];

  for (const result of document.querySelectorAll('li.b_algo')) {
    const anchor = result.querySelector('h2 a');
    if (!anchor) continue;

    const title = decodeEntities(anchor.textContent?.trim() ?? '');
    const url = resolveBingUrl(anchor.getAttribute('href') ?? '');
    if (!title || !/^https?:\/\//.test(url)) continue;

    const snippet = result.querySelector('.b_caption p') ?? result.querySelector('p');
    const excerpt = snippet?.textContent ? decodeEntities(snippet.textContent.trim()) : undefined;

    items.push({
      intent: 'article',
      id: url,
      title,
      url,
      source: 'Bing',
      excerpt: excerpt || undefined,
    });
  }

  return items;
}

function resolveBingUrl(href: string): string {
  try {
    const parsed = new URL(href, 'https://cn.bing.com');
    const encoded = parsed.searchParams.get('u');
    if (parsed.pathname === '/ck/a' && encoded?.startsWith('a1')) {
      return decodeBase64Url(encoded.slice(2));
    }
    return href;
  } catch {
    return href;
  }
}
