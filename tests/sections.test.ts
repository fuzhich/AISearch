import { describe, expect, it } from 'vitest';
import { buildSections } from '../core/render/sections';
import type { ContentItem } from '../core/types';

const items: ContentItem[] = [
  { intent: 'image', id: 'i1', title: '图', url: 'https://example.com/img', source: '演示', imageUrl: 'https://example.com/img.png' },
  { intent: 'article', id: 'a1', title: '文', url: 'https://example.com/a', source: '演示' },
  { intent: 'video', id: 'v1', title: '视频', url: 'https://example.com/v', source: '演示', provider: 'bilibili' },
];

describe('buildSections', () => {
  it('主意图分组排在最前', () => {
    const sections = buildSections('video', items);
    expect(sections[0]!.intent).toBe('video');
    expect(sections.map((section) => section.intent)).toEqual(['video', 'article', 'image']);
  });

  it('不输出空分组', () => {
    const sections = buildSections('article', items);
    expect(sections.every((section) => section.items.length > 0)).toBe(true);
    expect(sections).toHaveLength(3);
  });

  it('标题为中文标签', () => {
    const sections = buildSections('article', items);
    expect(sections.find((section) => section.intent === 'image')?.title).toBe('图片');
  });
});
