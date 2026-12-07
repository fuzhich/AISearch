import { describe, expect, it } from 'vitest';
import { clampSearchPlan, parseSearchPlan } from '../core/search/plan';

describe('clampSearchPlan', () => {
  it('限制轮数、条数并去重', () => {
    const plan = clampSearchPlan(
      {
        searches: [
          { query: '黑洞 定义', limit: 99 },
          { query: '黑洞 定义', limit: 8 },
          { query: '黑洞 原理', limit: 2 },
          { query: '黑洞 观测', limit: 8 },
          { query: '黑洞 第四个', limit: 8 },
        ],
        fallbackQuery: '黑洞',
      },
      3,
      10,
    );
    expect(plan.searches.map((step) => step.query)).toEqual(['黑洞 定义', '黑洞 原理', '黑洞 观测']);
    expect(plan.searches[0]!.limit).toBe(10);
    expect(plan.searches[1]!.limit).toBe(3);
    expect(plan.fallbackQuery).toBe('黑洞');
  });

  it('fallback 与子查询重复时移除', () => {
    const plan = clampSearchPlan(
      { searches: [{ query: '猫', limit: 5 }], fallbackQuery: '猫' },
      3,
      10,
    );
    expect(plan.fallbackQuery).toBeUndefined();
  });
});

describe('parseSearchPlan', () => {
  it('解析围栏 JSON 并裁剪', () => {
    const raw =
      '```json\n{"searches":[{"query":"猫","limit":8}],"fallbackQuery":"猫咪","reason":"简单"}\n```';
    const plan = parseSearchPlan(raw, 3, 10);
    expect(plan.searches).toEqual([{ query: '猫', limit: 8 }]);
    expect(plan.fallbackQuery).toBe('猫咪');
  });

  it('空计划抛错', () => {
    expect(() => parseSearchPlan('{"searches":[]}', 3, 10)).toThrow();
  });
});
