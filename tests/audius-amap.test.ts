import { describe, expect, it } from 'vitest';
import { mapAudiusTracks } from '../core/search/adapters/audius';
import { mapAmapPlaces } from '../core/search/adapters/amap';

describe('mapAudiusTracks', () => {
  it('映射音频直链、封面与艺人', () => {
    const items = mapAudiusTracks({
      data: [
        {
          id: 'YmJWK',
          title: 'Lofi Mix',
          duration: 1690,
          permalink: '/omgkirby/lofi-mix',
          artwork: { '480x480': 'https://example.com/cover.jpg' },
          user: { name: 'omgkirby' },
        },
        { title: '无 id' },
      ],
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      intent: 'audio',
      provider: 'audius',
      artist: 'omgkirby',
      coverUrl: 'https://example.com/cover.jpg',
      duration: '28:10',
      url: 'https://audius.co/omgkirby/lofi-mix',
    });
    expect(items[0]!.audioUrl).toContain('/v1/tracks/YmJWK/stream');
  });

  it('异常载荷返回空数组', () => {
    expect(mapAudiusTracks(null)).toEqual([]);
  });
});

describe('mapAmapPlaces', () => {
  it('映射坐标、地址与静态地图地址', () => {
    const items = mapAmapPlaces(
      {
        status: '1',
        pois: [
          { name: '外滩', address: '中山东一路', location: '121.490317,31.241701' },
          { name: '无坐标' },
        ],
      },
      'test-key',
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      intent: 'map',
      provider: 'amap',
      title: '外滩',
      address: '中山东一路',
      lat: 31.241701,
      lon: 121.490317,
    });
    expect(items[0]!.mapImageUrl).toContain('staticmap');
    expect(items[0]!.mapImageUrl).toContain('markers=');
    expect(items[0]!.url).toContain('uri.amap.com/marker');
  });

  it('状态失败返回空数组', () => {
    expect(mapAmapPlaces({ status: '0', info: 'INVALID_USER_KEY' }, 'k')).toEqual([]);
  });
});
