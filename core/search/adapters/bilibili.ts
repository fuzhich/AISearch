import type { VideoItem } from '../../types';
import type { SearchBackend } from '../types';
import { ensureHttps, stripTags } from '../../../shared/html';
import { md5 } from '../../../shared/md5';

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

const MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35,
  27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
  37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4,
  22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
];

const WBI_KEY_TTL_MS = 24 * 60 * 60 * 1000;
const MIN_REQUEST_INTERVAL_MS = 750;

let cachedKeys: { imgKey: string; subKey: string; fetchedAt: number } | null = null;
let lastRequestAt = 0;

export function computeMixinKey(imgKey: string, subKey: string): string {
  const raw = imgKey + subKey;
  let key = '';
  for (const index of MIXIN_KEY_ENC_TAB) key += raw[index] ?? '';
  return key.slice(0, 32);
}

function encodeValue(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, '');
}

export function signWbiParams(
  params: Record<string, string | number>,
  mixinKey: string,
  timestamp: number,
): URLSearchParams {
  const entries = Object.entries({ ...params, wts: String(timestamp) }).map(
    ([key, value]) => [key, String(value)] as const,
  );
  entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const query = entries.map(([key, value]) => `${encodeValue(key)}=${encodeValue(value)}`).join('&');
  const wRid = md5(query + mixinKey);

  const searchParams = new URLSearchParams();
  for (const [key, value] of entries) searchParams.set(key, value);
  searchParams.set('w_rid', wRid);
  return searchParams;
}

async function waitForRequestSlot(): Promise<void> {
  const wait = MIN_REQUEST_INTERVAL_MS - (Date.now() - lastRequestAt);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequestAt = Date.now();
}

function extractKeyName(url: string): string {
  return url.slice(url.lastIndexOf('/') + 1).split('.')[0] ?? '';
}

async function getWbiKeys(): Promise<{ imgKey: string; subKey: string }> {
  if (cachedKeys && Date.now() - cachedKeys.fetchedAt < WBI_KEY_TTL_MS) {
    return { imgKey: cachedKeys.imgKey, subKey: cachedKeys.subKey };
  }

  const response = await fetch('https://api.bilibili.com/x/web-interface/nav', {
    headers: { Accept: 'application/json' },
    credentials: 'include',
    signal: AbortSignal.timeout(12000),
  });
  if (response.status === 412) throw new Error('B站风控限制（412），请稍后重试');
  if (!response.ok) throw new Error(`B站 WBI 密钥请求失败: HTTP ${response.status}`);

  const payload = (await response.json()) as {
    data?: { wbi_img?: { img_url?: string; sub_url?: string } };
  };
  const imgUrl = payload.data?.wbi_img?.img_url;
  const subUrl = payload.data?.wbi_img?.sub_url;
  if (typeof imgUrl !== 'string' || typeof subUrl !== 'string') {
    throw new Error('B站 WBI 密钥获取失败');
  }

  cachedKeys = {
    imgKey: extractKeyName(imgUrl),
    subKey: extractKeyName(subUrl),
    fetchedAt: Date.now(),
  };
  return { imgKey: cachedKeys.imgKey, subKey: cachedKeys.subKey };
}

export const bilibiliBackend: SearchBackend = {
  id: 'bilibili',
  label: '哔哩哔哩',
  supportedIntents: ['video'],
  async search(query) {
    await waitForRequestSlot();
    const { imgKey, subKey } = await getWbiKeys();
    const mixinKey = computeMixinKey(imgKey, subKey);
    const signed = signWbiParams(
      { search_type: 'video', keyword: query, page: 1 },
      mixinKey,
      Math.floor(Date.now() / 1000),
    );

    const response = await fetch(
      `https://api.bilibili.com/x/web-interface/wbi/search/type?${signed.toString()}`,
      {
        headers: { Accept: 'application/json' },
        credentials: 'include',
        signal: AbortSignal.timeout(12000),
      },
    );
    if (response.status === 412) throw new Error('B站风控限制（412），请稍后重试');
    if (!response.ok) throw new Error(`B站请求失败: HTTP ${response.status}`);

    const payload = (await response.json()) as BilibiliSearchPayload;
    if (payload.code === -352 || payload.code === -403) {
      cachedKeys = null;
      throw new Error(`B站签名被拒绝（${payload.code}），请稍后重试`);
    }
    return mapBilibiliSearch(payload);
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
