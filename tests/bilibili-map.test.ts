import { describe, expect, it } from 'vitest';
import { mapBilibiliSearch } from '../core/search/adapters/bilibili';

describe('mapBilibiliSearch', () => {
  it('归一化 B站搜索结果', () => {
    const payload = {
      code: 0,
      data: {
        result: [
          {
            type: 'video',
            bvid: 'BV1xx411c7mD',
            title: '<em class="keyword">猫</em>咪的日常',
            pic: '//i0.hdslb.com/cover.jpg',
            arcurl: 'https://www.bilibili.com/video/BV1xx411c7mD',
            author: '测试UP',
            duration: '03:24',
            play: 123456,
          },
          { type: 'article', id: 1 },
          { type: 'video', bvid: 'BV1yy411c7mE', title: '第二条' },
        ],
      },
    };

    const items = mapBilibiliSearch(payload);

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      intent: 'video',
      id: 'BV1xx411c7mD',
      title: '猫咪的日常',
      coverUrl: 'https://i0.hdslb.com/cover.jpg',
      author: '测试UP',
      duration: '03:24',
      viewCount: 123456,
    });
    expect(items[0]!.embedUrl).toContain('bvid=BV1xx411c7mD');
    expect(items[1]!.url).toBe('https://www.bilibili.com/video/BV1yy411c7mE');
  });

  it('接口错误码抛出异常', () => {
    expect(() => mapBilibiliSearch({ code: -412 })).toThrow('B站接口返回错误码');
  });
});
