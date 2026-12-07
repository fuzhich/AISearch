import { describe, expect, it } from 'vitest';
import { selectContextQueries, type SearchRecord } from '../core/intent/context';
import {
  buildMemoryPrompt,
  materialPolicyText,
  maxMaterialsForAffinity,
} from '../core/intent/prompt';

function record(effectiveQuery: string, timestamp: number, query = effectiveQuery): SearchRecord {
  return { query, effectiveQuery, intent: 'article', timestamp };
}

describe('selectContextQueries', () => {
  it('记忆记录为新→旧，输出按旧→新排列', () => {
    const records = [record('黑洞 视频', 3), record('黑洞的图片', 2), record('黑洞', 1)];
    expect(selectContextQueries(records)).toEqual(['黑洞', '黑洞的图片', '黑洞 视频']);
  });

  it('去重后取最近的 N 条，并按旧→新排列', () => {
    const records = [
      record('黑洞', 4),
      record('黑洞', 3),
      record('猫咪', 2),
      record('量子力学', 1),
    ];
    expect(selectContextQueries(records, 2)).toEqual(['猫咪', '黑洞']);
  });

  it('忽略空查询', () => {
    expect(selectContextQueries([record('  ', 1), record('黑洞', 2)])).toEqual(['黑洞']);
  });
});

describe('buildMemoryPrompt（记忆 = 分层 prompt）', () => {
  it('包含关注摘要、编号记忆与当前查询', () => {
    const prompt = buildMemoryPrompt('它的视频', '- 用户关注黑洞科普', [
      record('黑洞', 1_700_000_000_000),
      record('黑洞 图片', 1_700_000_100_000),
    ]);
    expect(prompt).toContain('【用户关注摘要】');
    expect(prompt).toContain('- 用户关注黑洞科普');
    expect(prompt).toContain('1. ');
    expect(prompt).toContain('2. ');
    expect(prompt).toContain('【当前查询】\n它的视频');
  });

  it('无摘要与无记忆时给出占位', () => {
    const prompt = buildMemoryPrompt('黑洞', '', []);
    expect(prompt).toContain('（暂无）');
    expect(prompt).toContain('【当前查询】\n黑洞');
  });

  it('生效查询与原始查询不同时附带原始查询', () => {
    const prompt = buildMemoryPrompt('它的视频', '', [
      record('黑洞 视频', 1_700_000_000_000, '它'),
    ]);
    expect(prompt).toContain('黑洞 视频（原始查询：它）');
  });

  it('包含用户收藏的资料标题（本次会话）', () => {
    const prompt = buildMemoryPrompt('猫', '', [], ['猫猫（Bing 图片）']);
    expect(prompt).toContain('【用户收藏的资料（本次会话，共 1 条）】');
    expect(prompt).toContain('猫猫（Bing 图片）');
  });

  it('显示检索预算与候选总数', () => {
    const prompt = buildMemoryPrompt('黑洞', '', [record('黑洞', 1)], [], 3);
    expect(prompt).toContain('共 1 条；本次最多选用 3 条');
  });

  it('按资料关联程度映射引用上限与策略', () => {
    expect(maxMaterialsForAffinity(0)).toBe(0);
    expect(maxMaterialsForAffinity(20)).toBe(1);
    expect(maxMaterialsForAffinity(50)).toBe(2);
    expect(maxMaterialsForAffinity(90)).toBe(3);
    expect(materialPolicyText(0)).toContain('禁用资料引用');

    const prompt = buildMemoryPrompt('猫', '', [], ['资料A'], 5, 0);
    expect(prompt).toContain('【资料引用策略】');
    expect(prompt).toContain('禁用资料引用');
  });
});
