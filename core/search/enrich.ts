import { parseHTML } from 'linkedom';
import type { ArticleItem, ContentItem } from '../types';

const CACHE_TTL = 30 * 60 * 1000;
const FETCH_TIMEOUT = 6000;
const MAX_HTML_CHARS = 500_000;

const imageCache = new Map<string, { image: string | null; at: number }>();

export function extractOgImage(html: string, pageUrl: string): string | null {
  const { document } = parseHTML(html);
  const candidates = [
    document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
    document.querySelector('meta[property="og:image:url"]')?.getAttribute('content'),
    document.querySelector('meta[name="twitter:image"]')?.getAttribute('content'),
    document.querySelector('link[rel="image_src"]')?.getAttribute('href'),
  ];

  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (!value) continue;
    try {
      const url = new URL(value, pageUrl);
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.toString();
    } catch {
      // 忽略无法解析的地址
    }
  }
  return null;
}

async function fetchPageImage(pageUrl: string): Promise<string | null> {
  const cached = imageCache.get(pageUrl);
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.image;

  let image: string | null = null;
  try {
    const response = await fetch(pageUrl, {
      headers: { Accept: 'text/html' },
      credentials: 'omit',
      signal: AbortSignal.timeout(FETCH_TIMEOUT),
    });
    const contentType = response.headers.get('content-type') ?? '';
    if (response.ok && contentType.includes('html')) {
      const html = (await response.text()).slice(0, MAX_HTML_CHARS);
      image = extractOgImage(html, pageUrl);
    }
  } catch {
    image = null;
  }

  imageCache.set(pageUrl, { image, at: Date.now() });
  return image;
}

/** 为前 limit 篇文章抓取 og:image 作为卡片配图（失败静默跳过） */
export async function enrichArticleImages(
  items: ContentItem[],
  limit = 6,
): Promise<ContentItem[]> {
  const targets = items
    .filter((item): item is ArticleItem => item.intent === 'article' && /^https?:\/\//.test(item.url))
    .slice(0, limit);
  if (targets.length === 0) return items;

  const resolved = await Promise.all(
    targets.map(async (item) => [item.url, await fetchPageImage(item.url)] as const),
  );
  const images = new Map(resolved);

  return items.map((item) => {
    if (item.intent !== 'article') return item;
    const image = images.get(item.url);
    return image ? { ...item, imageUrl: image } : item;
  });
}
