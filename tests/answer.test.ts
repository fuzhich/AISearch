import { describe, expect, it } from 'vitest';
import {
  buildAnswerPrompt,
  buildMaterialsMessage,
  buildSources,
  parseAnswerText,
} from '../core/answer/generate';
import type { ContentItem } from '../core/types';

const items: ContentItem[] = [
  {
    intent: 'article',
    id: 'a1',
    title: '黑洞_百度百科',
    url: 'https://example.com/1',
    source: 'Bing',
    excerpt: '黑洞是时空曲率极大的天体…',
  },
  {
    intent: 'image',
    id: 'i1',
    title: '图',
    url: 'https://example.com/i',
    source: 'Bing 图片',
    imageUrl: 'https://example.com/i.jpg',
  },
  {
    intent: 'article',
    id: 'a2',
    title: '黑洞的形成',
    url: 'https://example.com/2',
    source: 'Bing',
    excerpt: '大质量恒星坍缩…',
  },
];

describe('buildSources', () => {
  it('只保留文章来源并按顺序编号', () => {
    const sources = buildSources(items);
    expect(sources).toHaveLength(2);
    expect(sources[0]).toMatchObject({ index: 1, title: '黑洞_百度百科' });
    expect(sources[1]!.index).toBe(2);
  });

  it('限制来源条数', () => {
    const many = Array.from(
      { length: 10 },
      (_, index): ContentItem => ({
        intent: 'article',
        id: `x${index}`,
        title: `标题${index}`,
        url: `https://example.com/x${index}`,
        source: 'Bing',
      }),
    );
    expect(buildSources(many, 6)).toHaveLength(6);
  });
});

describe('buildAnswerPrompt', () => {
  it('编号呈现来源并包含当前问题', () => {
    const prompt = buildAnswerPrompt('黑洞是什么', buildSources(items));
    expect(prompt).toContain('用户问题：黑洞是什么');
    expect(prompt).toContain('[1] 黑洞_百度百科');
    expect(prompt).toContain('[2] 黑洞的形成');
  });

  it('注入用户关注摘要', () => {
    const prompt = buildAnswerPrompt('黑洞是什么', buildSources(items), '- 关注天文');
    expect(prompt).toContain('- 关注天文');
  });
});

describe('buildMaterialsMessage', () => {
  it('包含资料编号、标题、来源与摘要', () => {
    const message = buildMaterialsMessage([
      {
        title: '黑洞_百科',
        source: 'Bing',
        url: 'https://example.com/1',
        excerpt: '黑洞是时空曲率极大的天体',
      },
      { title: '黑洞的形成', source: 'Bing', url: 'https://example.com/2' },
    ]);
    expect(message).toContain('资料1：黑洞_百科');
    expect(message).toContain('来源：Bing');
    expect(message).toContain('摘要：黑洞是时空曲率极大的天体');
    expect(message).toContain('资料2：黑洞的形成');
  });
});

describe('parseAnswerText', () => {
  it('解析回答与追问', () => {
    const result = parseAnswerText(
      '{"answer":"黑洞是…[1]","followUps":["黑洞有多大","怎么观测"],"confidence":0.9}',
    );
    expect(result.answer).toBe('黑洞是…[1]');
    expect(result.followUps).toEqual(['黑洞有多大', '怎么观测']);
  });

  it('支持代码围栏并限制追问数量', () => {
    const result = parseAnswerText('```json\n{"answer":"a","followUps":["1","2","3","4"]}\n```');
    expect(result.followUps).toHaveLength(3);
  });

  it('缺少 answer 抛错', () => {
    expect(() => parseAnswerText('{"followUps":[]}')).toThrow();
  });

  it('纯文本回答兜底', () => {
    const result = parseAnswerText('图中的人物是五条悟。');
    expect(result.answer).toBe('图中的人物是五条悟。');
    expect(result.followUps).toEqual([]);
  });

  it('正文后附带 JSON 信封时取结构化内容', () => {
    const raw =
      '你好！图片里的人物是乙骨忧太。\n\n' +
      '{"answer":"你好！图片里的人物是乙骨忧太。","followUps":["图里是乙骨忧太吗？","帮我找壁纸"],"confidence":0.72}';
    const result = parseAnswerText(raw);
    expect(result.answer).toBe('你好！图片里的人物是乙骨忧太。');
    expect(result.followUps).toEqual(['图里是乙骨忧太吗？', '帮我找壁纸']);
  });

  it('正文后附带无效 JSON 时剥离残留', () => {
    const result = parseAnswerText('图中人物是乙骨忧太。\n{"foo":"bar"}');
    expect(result.answer).toBe('图中人物是乙骨忧太。');
    expect(result.followUps).toEqual([]);
  });

  it('截断的 JSON 信封被剥离', () => {
    const result = parseAnswerText('图中人物是乙骨忧太。\n{"answer":"图中人物是乙骨忧太。","followUps":[');
    expect(result.answer).toBe('图中人物是乙骨忧太。');
  });
});
