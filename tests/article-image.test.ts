import { afterEach, describe, expect, it, vi } from 'vitest';
import { enrichArticleImages, extractOgImage } from '../core/search/enrich';
import type { ContentItem } from '../core/types';

describe('extractOgImage', () => {
  it('解析 og:image 并解析相对地址', () => {
    const html = '<html><head><meta property="og:image" content="/images/cover.jpg"></head></html>';
    expect(extractOgImage(html, 'https://example.com/posts/1')).toBe(
      'https://example.com/images/cover.jpg',
    );
  });

  it('回退到 twitter:image', () => {
    const html = '<meta name="twitter:image" content="https://cdn.example.com/a.png">';
    expect(extractOgImage(html, 'https://example.com/')).toBe('https://cdn.example.com/a.png');
  });

  it('无图或非法协议返回 null', () => {
    expect(extractOgImage('<html></html>', 'https://example.com/')).toBeNull();
    expect(
      extractOgImage('<meta property="og:image" content="javascript:alert(1)">', 'https://example.com/'),
    ).toBeNull();
  });
});

describe('enrichArticleImages', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('抓取网页图片并附加到文章', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('<meta property="og:image" content="https://cdn.example.com/cover.png">', {
            status: 200,
            headers: { 'content-type': 'text/html; charset=utf-8' },
          }),
      ),
    );

    const items: ContentItem[] = [
      { intent: 'article', id: 'a1', title: '文章', url: 'https://example.com/post-1', source: 'Bing' },
      {
        intent: 'image',
        id: 'i1',
        title: '图',
        url: 'https://example.com/i',
        source: 'Bing 图片',
        imageUrl: 'https://example.com/i.jpg',
      },
    ];

    const enriched = await enrichArticleImages(items, 6);
    expect(enriched[0]).toMatchObject({ imageUrl: 'https://cdn.example.com/cover.png' });
    expect(enriched[1]).toEqual(items[1]);
  });

  it('抓取失败时保持原样', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('nope', { status: 500, headers: { 'content-type': 'text/html' } })),
    );
    const items: ContentItem[] = [
      { intent: 'article', id: 'a2', title: '文章', url: 'https://example.com/post-2', source: 'Bing' },
    ];
    const enriched = await enrichArticleImages(items, 6);
    expect(enriched[0]).toEqual(items[0]);
  });
});
