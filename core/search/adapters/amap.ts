import type { MapItem } from '../../types';
import type { SearchBackend } from '../types';
import { getSettings } from '../../../shared/storage';

interface AmapPoi {
  name?: string;
  address?: string | unknown[];
  location?: string;
  cityname?: string | unknown[];
}

interface AmapResponse {
  status?: string;
  info?: string;
  pois?: AmapPoi[];
}

export const amapBackend: SearchBackend = {
  id: 'amap',
  label: '高德地图',
  supportedIntents: ['map'],
  async search(query) {
    const settings = await getSettings();
    const key = settings.amapKey?.trim();
    if (!key) return [];

    const keywords = query.replace(/地图|位置|地址|在哪|导航|附近|路线|怎么走/g, ' ').trim() || query;
    const url = `https://restapi.amap.com/v3/place/text?keywords=${encodeURIComponent(keywords)}&offset=8&page=1&extensions=base&key=${encodeURIComponent(key)}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`高德地图请求失败: HTTP ${response.status}`);
    return mapAmapPlaces(await response.json(), key);
  },
};

export function mapAmapPlaces(payload: unknown, key: string): MapItem[] {
  const data = payload as AmapResponse | null;
  if (!data || data.status !== '1' || !Array.isArray(data.pois)) return [];

  const items: MapItem[] = [];
  for (const poi of data.pois) {
    const title = typeof poi.name === 'string' ? poi.name.trim() : '';
    if (!title || typeof poi.location !== 'string') continue;

    const [lngRaw, latRaw] = poi.location.split(',');
    const lon = Number(lngRaw);
    const lat = Number(latRaw);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const address = typeof poi.address === 'string' && poi.address.trim() !== '[]'
      ? poi.address.trim()
      : undefined;

    items.push({
      intent: 'map',
      id: `amap-${lon}-${lat}-${title}`,
      title,
      url: `https://uri.amap.com/marker?position=${lon},${lat}&name=${encodeURIComponent(title)}&src=aisearch&coordinate=gaode&callnative=0`,
      source: '高德地图',
      provider: 'amap',
      lat,
      lon,
      address,
      mapImageUrl: `https://restapi.amap.com/v3/staticmap?location=${lon},${lat}&zoom=15&size=750*500&markers=mid,0xFF3B30,A:${lon},${lat}&key=${encodeURIComponent(key)}`,
    });
  }
  return items;
}
