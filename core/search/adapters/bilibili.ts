import type { VideoItem } from '../../types';
import type { SearchBackend } from '../types';
import { ensureHttps, stripTags } from '../../../shared/html';

interface BilibiliSearchItem {
  type?: string;
  bvid?: string;
  title?: string;
  pic?: string;
  arcurl?: string;
  author?: string;
  duration?: string;
  play?: number;
}

interface BilibiliSearchPayload {
  code?: number;
  data?: { result?: BilibiliSearchItem[] };
}

export const bilibiliBackend: SearchBackend = {
  id: 'bilibili',
  label: '哔哩哔哩',
  supportedIntents: ['video'],
  async search(query) {
    const response = await fetch(
      `https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(query)}&page=1`,
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000) },
    );
    if (!response.ok) throw new Error(`B站请求失败: HTTP ${response.status}`);
    return mapBilibiliSearch(await response.json());
  },
};

export function mapBilibiliSearch(payload: unknown): VideoItem[] {
  const data = payload as BilibiliSearchPayload;
  if (typeof data?.code === 'number' && data.code !== 0) {
    throw new Error(`B站接口返回错误码: ${data.code}`);
  }

  const results = data?.data?.result;
  if (!Array.isArray(results)) return [];

  const items: VideoItem[] = [];
  for (const raw of results) {
    if (raw.type !== 'video' || typeof raw.bvid !== 'string') continue;
    const bvid = raw.bvid;

    items.push({
      intent: 'video',
      id: bvid,
      title: stripTags(String(raw.title ?? '')),
      url: raw.arcurl ?? `https://www.bilibili.com/video/${bvid}`,
      source: '哔哩哔哩',
      provider: 'bilibili',
      embedUrl: `https://player.bilibili.com/player.html?bvid=${bvid}&autoplay=0`,
      coverUrl: ensureHttps(raw.pic),
      author: raw.author,
      duration: raw.duration,
      viewCount: typeof raw.play === 'number' ? raw.play : undefined,
    });
  }
  return items;
}
