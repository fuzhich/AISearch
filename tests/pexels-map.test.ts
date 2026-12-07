import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({
  browser: {
    storage: {
      local: {
        get: async () => ({}),
        set: async () => {},
      },
    },
  },
}));

import { mapPexelsVideos } from '../core/search/adapters/pexels';

describe('mapPexelsVideos', () => {
  it('映射直链 mp4、封面、时长与作者', () => {
    const payload = {
      videos: [
        {
          id: 12345,
          url: 'https://www.pexels.com/video/12345/',
          image: 'https://images.pexels.com/cover.jpg',
          alt: 'cat playing',
          duration: 65,
          user: { name: 'Pexels User' },
          video_files: [
            { link: 'https://cdn.example.com/big.mp4', file_type: 'video/mp4', width: 2560 },
            { link: 'https://cdn.example.com/mid.mp4', file_type: 'video/mp4', width: 1280 },
            { link: 'https://cdn.example.com/low.m3u8', file_type: 'application/x-mpegURL', width: 640 },
          ],
        },
        { id: 99, url: 'https://www.pexels.com/video/99/', video_files: [] },
      ],
    };

    const items = mapPexelsVideos(payload);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      intent: 'video',
      provider: 'pexels',
      title: 'cat playing',
      videoUrl: 'https://cdn.example.com/mid.mp4',
      coverUrl: 'https://images.pexels.com/cover.jpg',
      author: 'Pexels User',
      duration: '1:05',
    });
  });
});
