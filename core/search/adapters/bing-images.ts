import { parseHTML } from 'linkedom';
import type { ImageItem } from '../../types';
import type { SearchBackend } from '../types';
import { decodeEntities } from '../../../shared/html';

interface BingImageMeta {
  murl?: string;
  purl?: string;
  turl?: string;
  t?: string;
}

export const bingImagesBackend: SearchBackend = {
  id: 'bing-images',
  label: 'Bing 图片',
  supportedIntents: ['image'],
  async search(query) {
    const response = await fetch(`https://cn.bing.com/images/search?q=${encodeURIComponent(query)}`, {
      headers: { Accept: 'text/html' },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error(`Bing 图片请求失败: HTTP ${response.status}`);
    return parseBingImages(await response.text());
  },
};

export function parseBingImages(html: string): ImageItem[] {
  const { document } = parseHTML(html);
  const items: ImageItem[] = [];
  const seen = new Set<string>();

  for (const anchor of document.querySelectorAll('a.iusc')) {
    const rawMeta = anchor.getAttribute('m');
    if (!rawMeta) continue;

    let meta: BingImageMeta;
    try {
      meta = JSON.parse(decodeEntities(rawMeta)) as BingImageMeta;
    } catch {
      continue;
    }

    const imageUrl = meta.murl;
    if (typeof imageUrl !== 'string' || !/^https?:\/\//.test(imageUrl) || seen.has(imageUrl)) continue;
    seen.add(imageUrl);

    const pageUrl = typeof meta.purl === 'string' && /^https?:\/\//.test(meta.purl) ? meta.purl : imageUrl;

    items.push({
      intent: 'image',
      id: imageUrl,
      title: typeof meta.t === 'string' && meta.t.trim() ? decodeEntities(meta.t.trim()) : '图片',
      url: pageUrl,
      source: 'Bing 图片',
      imageUrl,
      thumbnailUrl: typeof meta.turl === 'string' ? meta.turl : undefined,
    });
  }

  return items;
}
