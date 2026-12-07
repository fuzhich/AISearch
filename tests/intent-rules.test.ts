import { describe, expect, it } from 'vitest';
import { classifyByRules } from '../core/intent/rules';

describe('classifyByRules', () => {
  it('识别视频意图', () => {
    expect(classifyByRules('猫咪视频').intent).toBe('video');
    expect(classifyByRules('b站 鬼畜').intent).toBe('video');
  });

  it('识别图片意图', () => {
    expect(classifyByRules('猫的图片').intent).toBe('image');
    expect(classifyByRules('高清壁纸 4k').intent).toBe('image');
  });

  it('识别下载意图', () => {
    expect(classifyByRules('Node.js 安装包下载').intent).toBe('download');
    expect(classifyByRules('apk').intent).toBe('download');
  });

  it('识别网站意图', () => {
    expect(classifyByRules('哔哩哔哩官网').intent).toBe('site');
    expect(classifyByRules('site:example.com').intent).toBe('site');
  });

  it('识别音乐意图', () => {
    expect(classifyByRules('周杰伦 音乐').intent).toBe('audio');
    expect(classifyByRules('听歌 无损').intent).toBe('audio');
  });

  it('识别地图意图', () => {
    expect(classifyByRules('上海 地图').intent).toBe('map');
    expect(classifyByRules('附近的地铁站').intent).toBe('map');
  });

  it('识别数据意图', () => {
    expect(classifyByRules('美元兑人民币汇率走势').intent).toBe('data');
    expect(classifyByRules('上海未来一周天气').intent).toBe('data');
    expect(classifyByRules('中国 GDP 数据').intent).toBe('data');
  });

  it('默认回退到文章意图', () => {
    const result = classifyByRules('黑洞是什么');
    expect(result.intent).toBe('article');
    expect(result.source).toBe('rule');
    expect(result.confidence).toBeLessThan(0.5);
  });

  it('问答型查询标记 answerable', () => {
    expect(classifyByRules('黑洞是什么').answerable).toBe(true);
    expect(classifyByRules('如何学习粒子物理').answerable).toBe(true);
    expect(classifyByRules('黑洞').answerable).toBe(false);
    expect(classifyByRules('猫咪视频').answerable).toBe(false);
  });

  it('寒暄类不需要联网搜索', () => {
    expect(classifyByRules('你好').needsSearch).toBe(false);
    expect(classifyByRules('谢谢').needsSearch).toBe(false);
    expect(classifyByRules('黑洞是什么').needsSearch).toBe(true);
    expect(classifyByRules('猫咪视频').needsSearch).toBe(true);
  });
});
