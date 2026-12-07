import { describe, expect, it } from 'vitest';
import { normalizeIntent, parseLlmIntent, stripCodeFence } from '../core/intent/schema';

describe('parseLlmIntent', () => {
  it('解析纯 JSON 输出', () => {
    const result = parseLlmIntent('{"intent":"video","confidence":0.92,"reason":"想看视频"}');
    expect(result).toEqual({
      intent: 'video',
      confidence: 0.92,
      source: 'llm',
      reason: '想看视频',
      rewrittenQuery: undefined,
      usedContext: false,
      answerable: false,
      needsSearch: true,
    });
  });

  it('解析 answerable 标记', () => {
    expect(parseLlmIntent('{"intent":"article","answerable":true}').answerable).toBe(true);
    expect(parseLlmIntent('{"intent":"article"}').answerable).toBe(false);
  });

  it('解析 needsSearch 标记，缺省为 true', () => {
    expect(parseLlmIntent('{"intent":"article","needsSearch":false}').needsSearch).toBe(false);
    expect(parseLlmIntent('{"intent":"article"}').needsSearch).toBe(true);
  });

  it('解析本轮引用的资料编号', () => {
    expect(
      parseLlmIntent('{"intent":"article","usedMaterialIds":[2,1],"needsSearch":false}')
        .usedMaterialIds,
    ).toEqual([2, 1]);
    expect(parseLlmIntent('{"intent":"article"}').usedMaterialIds).toBeUndefined();
  });

  it('解析上下文改写字段', () => {
    const result = parseLlmIntent(
      '{"intent":"video","confidence":0.9,"rewrittenQuery":"黑洞 视频","usedContext":true}',
    );
    expect(result.rewrittenQuery).toBe('黑洞 视频');
    expect(result.usedContext).toBe(true);
  });

  it('无改写字段时 usedContext 默认 false', () => {
    const result = parseLlmIntent('{"intent":"article"}');
    expect(result.usedContext).toBe(false);
    expect(result.rewrittenQuery).toBeUndefined();
  });

  it('解析 LLM 选用的记忆编号', () => {
    const result = parseLlmIntent(
      '{"intent":"video","usedContext":true,"usedMemoryIds":[1,3],"rewrittenQuery":"黑洞 视频"}',
    );
    expect(result.usedMemoryIds).toEqual([1, 3]);
  });

  it('过滤非法记忆编号', () => {
    const result = parseLlmIntent('{"intent":"video","usedMemoryIds":[0,-1,2.5,2]}');
    expect(result.usedMemoryIds).toEqual([2]);
  });

  it('解析带 markdown 代码围栏的 JSON', () => {
    const result = parseLlmIntent('```json\n{"intent":"image"}\n```');
    expect(result.intent).toBe('image');
    expect(result.confidence).toBe(0.7);
  });

  it('支持中文意图别名', () => {
    expect(parseLlmIntent('{"intent":"下载"}').intent).toBe('download');
    expect(parseLlmIntent('{"intent":"音乐"}').intent).toBe('audio');
    expect(parseLlmIntent('{"intent":"地图"}').intent).toBe('map');
    expect(parseLlmIntent('{"intent":"数据"}').intent).toBe('data');
  });

  it('未知意图抛出错误', () => {
    expect(() => parseLlmIntent('{"intent":"music"}')).toThrow('无法识别的意图');
  });

  it('非法 JSON 抛出错误', () => {
    expect(() => parseLlmIntent('我觉得是视频')).toThrow();
  });
});

describe('normalizeIntent', () => {
  it('大小写归一', () => {
    expect(normalizeIntent('VIDEO')).toBe('video');
  });

  it('未知值返回 null', () => {
    expect(normalizeIntent('unknown')).toBeNull();
  });
});

describe('stripCodeFence', () => {
  it('无围栏时原样返回', () => {
    expect(stripCodeFence(' {"a":1} ')).toBe('{"a":1}');
  });
});
