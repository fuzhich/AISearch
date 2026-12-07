import type { VideoItem } from '../../types';
import type { SearchBackend } from '../types';
import { getSettings } from '../../../shared/storage';

interface PexelsVideoFile {
  link?: string;
  file_type?: string;
  quality?: string;
  width?: number;
  height?: number;
}

interface PexelsVideo {
  id?: number;
  url?: string;
  image?: string;
  alt?: string;
  duration?: number;
  user?: { name?: string };
  video_files?: PexelsVideoFile[];
}

interface PexelsResponse {
  videos?: PexelsVideo[];
}

export const pexelsBackend: SearchBackend = {
  id: 'pexels',
  label: 'Pexels 视频',
  supportedIntents: ['video'],
  async search(query) {
    const settings = await getSettings();
    const key = settings.pexelsApiKey?.trim();
    if (!key) return [];

    const response = await fetch(
      `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=12`,
      {
        headers: { Authorization: key, Accept: 'application/json' },
        signal: AbortSignal.timeout(12000),
      },
    );
    if (!response.ok) throw new Error(`Pexels 请求失败: HTTP ${response.status}`);
    return mapPexelsVideos(await response.json());
  },
};

export function mapPexelsVideos(payload: unknown): VideoItem[] {
  const data = payload as PexelsResponse;
  const videos = Array.isArray(data?.videos) ? data.videos : [];
  const items: VideoItem[] = [];

  for (const video of videos) {
    if (typeof video.id !== 'number' || typeof video.url !== 'string') continue;

    const files = (video.video_files ?? []).filter(
      (file) => file.file_type === 'video/mp4' && typeof file.link === 'string',
    );
    if (files.length === 0) continue;

    const preferred =
      files
        .filter((file) => (file.width ?? 0) <= 1280)
        .sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0] ?? files[0]!;

    items.push({
      intent: 'video',
      id: `pexels-${video.id}`,
      title: typeof video.alt === 'string' && video.alt.trim() ? video.alt.trim() : `Pexels 视频 #${video.id}`,
      url: video.url,
      source: 'Pexels',
      provider: 'pexels',
      videoUrl: preferred.link,
      coverUrl: typeof video.image === 'string' ? video.image : undefined,
      author: video.user?.name,
      duration: typeof video.duration === 'number' ? formatDuration(video.duration) : undefined,
    });
  }

  return items;
}

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}
