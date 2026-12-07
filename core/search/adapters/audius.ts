import type { AudioItem } from '../../types';
import type { SearchBackend } from '../types';

const APP_NAME = 'AISearch';
const API_BASE = 'https://api.audius.co/v1';

interface AudiusTrack {
  id?: string;
  title?: string;
  duration?: number;
  permalink?: string;
  artwork?: Record<string, string> | null;
  user?: { name?: string; handle?: string } | null;
}

interface AudiusResponse {
  data?: AudiusTrack[];
}

export const audiusBackend: SearchBackend = {
  id: 'audius',
  label: 'Audius 音乐',
  supportedIntents: ['audio'],
  async search(query) {
    const url = `${API_BASE}/tracks/search?query=${encodeURIComponent(query)}&app_name=${APP_NAME}&limit=12`;
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`Audius 请求失败: HTTP ${response.status}`);
    return mapAudiusTracks(await response.json());
  },
};

export function mapAudiusTracks(payload: unknown): AudioItem[] {
  const data = payload as AudiusResponse | null;
  const tracks = Array.isArray(data?.data) ? data.data : [];
  const items: AudioItem[] = [];

  for (const track of tracks) {
    if (typeof track.id !== 'string' || typeof track.title !== 'string') continue;
    const title = track.title.trim();
    if (!title) continue;

    const artwork = track.artwork ?? {};
    const coverUrl = artwork['480x480'] ?? artwork['150x150'] ?? artwork['1000x1000'];
    const permalink = typeof track.permalink === 'string' ? track.permalink.trim() : '';
    const pageUrl = permalink
      ? `https://audius.co${permalink.startsWith('/') ? permalink : `/${permalink}`}`
      : 'https://audius.co';

    items.push({
      intent: 'audio',
      id: `audius-${track.id}`,
      title,
      url: pageUrl,
      source: 'Audius',
      provider: 'audius',
      audioUrl: `${API_BASE}/tracks/${encodeURIComponent(track.id)}/stream?app_name=${APP_NAME}`,
      coverUrl: typeof coverUrl === 'string' ? coverUrl : undefined,
      artist: track.user?.name?.trim() || track.user?.handle,
      duration: typeof track.duration === 'number' ? formatDuration(track.duration) : undefined,
    });
  }

  return items;
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}
