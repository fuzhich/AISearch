import { describe, expect, it } from 'vitest';
import {
  mapDeepSeekSearchResults,
  resolveDeepSeekSearchEndpoint,
} from '../core/search/adapters/deepseek-search';

describe('resolveDeepSeekSearchEndpoint', () => {
  it('兼容带与不带 /v1 的 Base URL', () => {
    expect(resolveDeepSeekSearchEndpoint('https://api.deepseek.com/v1')).toBe(
      'https://api.deepseek.com/v1/tools/search',
    );
    expect(resolveDeepSeekSearchEndpoint('https://api.deepseek.com/')).toBe(
      'https://api.deepseek.com/v1/tools/search',
    );
    expect(resolveDeepSeekSearchEndpoint('')).toBe('https://api.deepseek.com/v1/tools/search');
  });
});

describe('mapDeepSeekSearchResults', () => {
  it('映射标题/摘要/站点并过滤无效项', () => {
    const items = mapDeepSeekSearchResults({
      results: [
        {
          title: '黑洞研究',
          url: 'https://example.com/a',
          summary: '最新观测证据',
          site_name: 'Example',
        },
        { title: '无链接' },
        { title: '仅有摘要', url: 'https://example.com/b', snippet: '片段文本', site_name: null },
      ],
    });
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      title: '黑洞研究',
      source: 'Example',
      excerpt: '最新观测证据',
    });
    expect(items[1]).toMatchObject({ source: 'DeepSeek 搜索', excerpt: '片段文本' });
  });

  it('异常载荷返回空数组', () => {
    expect(mapDeepSeekSearchResults(null)).toEqual([]);
    expect(mapDeepSeekSearchResults({})).toEqual([]);
  });
});
