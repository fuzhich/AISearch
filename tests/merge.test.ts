import { describe, expect, it } from 'vitest';
import { mergeItems, normalizeUrl } from '../core/search/merge';
import type { ArticleItem } from '../core/types';

function article(id: string, url: string): ArticleItem {
  return { intent: 'article', id, title: id, url, source: 'test' };
}

describe('normalizeUrl', () => {
  it('去掉 hash 与末尾斜杠并忽略大小写', () => {
    expect(normalizeUrl('https://Example.com/Path/#frag')).toBe('https://example.com/path');
  });

  it('非法 URL 退化为小写字符串', () => {
    expect(normalizeUrl('Not A Url')).toBe('not a url');
  });
});

describe('mergeItems', () => {
  it('按 URL 去重并保留首次出现的顺序', () => {
    const merged = mergeItems([
      [article('a', 'https://example.com/1')],
      [article('b', 'https://example.com/1/'), article('c', 'https://example.com/2')],
    ]);
    expect(merged.map((item) => item.id)).toEqual(['a', 'c']);
  });

  it('超过上限时截断', () => {
    const groups = [[article('a', 'https://example.com/1'), article('b', 'https://example.com/2'), article('c', 'https://example.com/3')]];
    expect(mergeItems(groups, 2)).toHaveLength(2);
  });
});
