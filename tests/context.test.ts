import { describe, expect, it } from 'vitest';
import { selectContextQueries, type SearchRecord } from '../core/intent/context';
import { buildContextUserPrompt, buildHistoryLines } from '../core/intent/prompt';

function record(effectiveQuery: string, timestamp: number): SearchRecord {
  return { query: effectiveQuery, effectiveQuery, intent: 'article', timestamp };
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

describe('buildContextUserPrompt', () => {
  it('包含历史与本次查询', () => {
    const prompt = buildContextUserPrompt('它的视频', ['黑洞', '黑洞的图片']);
    expect(prompt).toContain('1. 黑洞');
    expect(prompt).toContain('2. 黑洞的图片');
    expect(prompt).toContain('本次查询：它的视频');
  });

  it('空历史给出占位提示', () => {
    expect(buildHistoryLines([])).toBe('（无历史）');
    expect(buildContextUserPrompt('黑洞', [])).toContain('（无历史）');
  });
});
