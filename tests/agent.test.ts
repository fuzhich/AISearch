import { describe, expect, it } from 'vitest';
import {
  buildAgentTools,
  executeAgentTool,
  prioritizeByIntent,
  type AgentInput,
  type AgentToolState,
} from '../core/agent/tools';
import { buildAgentSystemPrompt } from '../core/agent/prompt';
import { runAgent } from '../core/agent/run';
import type { ChatMessage, ChatTool, ChatToolCall } from '../core/llm/chat';
import type { ContentItem } from '../core/types';
import { DEFAULT_SETTINGS, type Settings } from '../shared/storage';

const settings: Settings = {
  ...DEFAULT_SETTINGS,
  provider: 'deepseek',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: 'test-key',
  model: 'deepseek-flash',
};

function article(id: string, url: string): ContentItem {
  return {
    intent: 'article',
    id,
    title: `文章${id}`,
    url,
    source: '测试',
    excerpt: '测试摘要',
  };
}

const imageMaterial: ContentItem = {
  intent: 'image',
  id: 'img1',
  title: '图片资料',
  url: 'https://example.com/i',
  source: '测试',
  imageUrl: 'https://example.com/i.jpg',
};

function makeInput(overrides: Partial<AgentInput> = {}): AgentInput {
  return {
    query: '黑洞是什么',
    history: [],
    profile: '',
    memories: [],
    materials: [],
    contextWindow: 5,
    materialAffinity: 50,
    maxSearches: 2,
    maxPerSearch: 10,
    maxTotalItems: 40,
    ...overrides,
  };
}

function makeState(): AgentToolState {
  return {
    items: [],
    generatedData: [],
    sources: [],
    searchErrors: [],
    searches: 0,
    usedMaterials: [],
    followUps: [],
    pendingImageParts: [],
    touchedMemoryTimestamps: [],
  };
}

function call(name: string, args: unknown): ChatToolCall {
  return { id: name, type: 'function', function: { name, arguments: JSON.stringify(args) } };
}

const searchDeps = {
  search: async () => ({
    items: [article('a1', 'https://example.com/a1'), article('a2', 'https://example.com/a2')],
    errors: [],
  }),
};

describe('buildAgentTools', () => {
  it('有资料且档位允许时才提供 use_materials', () => {
    const withMaterials = makeInput({
      materials: [{ id: 1, item: imageMaterial }],
      materialAffinity: 50,
    });
    const names = buildAgentTools(withMaterials, 2).map((tool) => tool.function.name);
    expect(names).toContain('search');
    expect(names).toContain('use_materials');
    expect(names).toContain('recall_memory');
    expect(names).toContain('propose_followups');

    const disabled = makeInput({
      materials: [{ id: 1, item: imageMaterial }],
      materialAffinity: 0,
    });
    expect(buildAgentTools(disabled, 0).map((tool) => tool.function.name)).not.toContain(
      'use_materials',
    );
  });
});

describe('executeAgentTool · search', () => {
  it('执行检索、编号文章并记录主意图', async () => {
    const state = makeState();
    const output = await executeAgentTool(
      call('search', { query: '黑洞 定义', intent: 'article', limit: 5 }),
      makeInput(),
      state,
      searchDeps,
      3,
    );
    expect(output).toContain('[1] 文章a1');
    expect(output).toContain('[2] 文章a2');
    expect(state.searches).toBe(1);
    expect(state.items).toHaveLength(2);
    expect(state.sources).toHaveLength(2);
    expect(state.primaryIntent).toBe('article');
    expect(state.effectiveQuery).toBe('黑洞 定义');
  });

  it('音乐检索时资源卡与索引卡交错保留', async () => {
    const articles: ContentItem[] = Array.from({ length: 10 }, (_, index) => ({
      intent: 'article',
      id: `art${index}`,
      title: `文章${index}`,
      url: `https://example.com/art${index}`,
      source: 'Bing',
    }));
    const tracks: ContentItem[] = Array.from({ length: 3 }, (_, index) => ({
      intent: 'audio',
      id: `track${index}`,
      title: `歌曲${index}`,
      url: `https://example.com/track${index}`,
      source: 'Audius',
      provider: 'audius',
      audioUrl: `https://example.com/track${index}.mp3`,
    }));

    const state = makeState();
    await executeAgentTool(
      call('search', { query: '周杰伦 音乐', intent: 'audio', limit: 6 }),
      makeInput(),
      state,
      { search: async () => ({ items: [...articles, ...tracks], errors: [] }) },
      3,
    );

    expect(state.items).toHaveLength(6);
    expect(state.items.filter((item) => item.intent === 'audio')).toHaveLength(3);
    expect(state.items.filter((item) => item.intent === 'article')).toHaveLength(3);
  });

  it('模型误用 article 时自动补充音乐资源', async () => {
    const calls: string[] = [];
    const track: ContentItem = {
      intent: 'audio',
      id: 'track1',
      title: '歌曲1',
      url: 'https://example.com/track1',
      source: 'Audius',
      provider: 'audius',
      audioUrl: 'https://example.com/track1.mp3',
    };
    const state = makeState();
    const output = await executeAgentTool(
      call('search', { query: '周杰伦 音乐', intent: 'article', limit: 6 }),
      makeInput(),
      state,
      {
        search: async (_query, intent) => {
          calls.push(intent);
          return {
            items: intent === 'audio' ? [track] : [article('a1', 'https://example.com/a1')],
            errors: [],
          };
        },
      },
      3,
    );

    expect(calls).toEqual(['audio']);
    expect(state.primaryIntent).toBe('audio');
    expect(state.items).toHaveLength(1);
    expect(state.items.every((item) => item.intent === 'audio')).toBe(true);
    expect(output).toContain('自动补充');
  });

  it('模型误用 article 时自动补充数据图表', async () => {
    const calls: string[] = [];
    const chart: ContentItem = {
      intent: 'data',
      id: 'wb1',
      title: '中国GDP（2023-2024）',
      url: 'https://data.worldbank.org/',
      source: '世界银行',
      provider: 'worldbank',
      data: {
        kind: 'chart',
        chartType: 'area',
        labels: ['2023', '2024'],
        series: [{ name: 'GDP', values: [1, 2] }],
      },
    };
    const state = makeState();
    const output = await executeAgentTool(
      call('search', { query: '中国 GDP 走势', intent: 'article', limit: 6 }),
      makeInput(),
      state,
      {
        search: async (_query, intent) => {
          calls.push(intent);
          return {
            items: intent === 'data' ? [chart] : [article('a1', 'https://example.com/a1')],
            errors: [],
          };
        },
      },
      3,
    );

    expect(calls).toEqual(['article', 'data']);
    expect(state.items.some((item) => item.intent === 'data')).toBe(true);
    expect(output).toContain('自动补充');
  });

  it('超过检索次数上限时拒绝执行', async () => {
    const state = makeState();
    state.searches = 2;
    const output = await executeAgentTool(
      call('search', { query: '黑洞' }),
      makeInput({ maxSearches: 2 }),
      state,
      searchDeps,
      3,
    );
    expect(output).toContain('上限');
    expect(state.searches).toBe(2);
  });
});

describe('prioritizeByIntent', () => {
  it('意图资源优先且与索引卡交错，截断不丢资源', () => {
    const items: ContentItem[] = [
      ...Array.from({ length: 5 }, (_, index): ContentItem => ({
        intent: 'article',
        id: `a${index}`,
        title: `文章${index}`,
        url: `https://example.com/a${index}`,
        source: 'Bing',
      })),
      ...Array.from({ length: 2 }, (_, index): ContentItem => ({
        intent: 'audio',
        id: `m${index}`,
        title: `音乐${index}`,
        url: `https://example.com/m${index}`,
        source: 'Audius',
        provider: 'audius',
        audioUrl: `https://example.com/m${index}.mp3`,
      })),
    ];
    const picked = prioritizeByIntent(items, 'audio', 4);
    expect(picked).toHaveLength(4);
    expect(picked[0]!.intent).toBe('audio');
    expect(picked.filter((item) => item.intent === 'audio')).toHaveLength(2);
    expect(picked.filter((item) => item.intent === 'article')).toHaveLength(2);
  });
});

describe('executeAgentTool · use_materials', () => {
  it('按上限选用资料并附带图片内容块', async () => {
    const input = makeInput({
      materials: [
        { id: 1, item: imageMaterial },
        { id: 2, item: article('a9', 'https://example.com/a9') },
      ],
    });
    const state = makeState();
    const output = await executeAgentTool(
      call('use_materials', { ids: [1, 2] }),
      input,
      state,
      searchDeps,
      1,
    );
    expect(output).toContain('已选用');
    expect(state.usedMaterials).toHaveLength(1);
    expect(state.usedMaterials[0]!.id).toBe(1);
    expect(
      state.pendingImageParts.some((part) => part.type === 'image_url'),
    ).toBe(true);
  });

  it('无效编号给出可选列表', async () => {
    const input = makeInput({ materials: [{ id: 1, item: imageMaterial }] });
    const output = await executeAgentTool(
      call('use_materials', { ids: [9] }),
      input,
      makeState(),
      searchDeps,
      3,
    );
    expect(output).toContain('没有找到');
    expect(output).toContain('1');
  });
});

describe('executeAgentTool · render_data', () => {
  it('把数字整理成表格卡片', async () => {
    const state = makeState();
    const output = await executeAgentTool(
      call('render_data', {
        title: '14 城 26 场场次表',
        source: '微博统计，非官方',
        table: {
          columns: ['城市', '场次', '备注'],
          rows: [
            ['上海', '3', '连开'],
            ['深圳', '2', '秒罄'],
            ['', '', ''],
          ],
        },
      }),
      makeInput(),
      state,
      searchDeps,
      3,
    );
    expect(output).toContain('表格卡片');
    expect(state.generatedData).toHaveLength(1);
    const item = state.generatedData[0]!;
    expect(item.provider).toBe('agent');
    expect(item.source).toBe('微博统计，非官方');
    expect(item.data.kind).toBe('table');
    if (item.data.kind !== 'table') throw new Error('expected table');
    expect(item.data.columns).toEqual(['城市', '场次', '备注']);
    expect(item.data.rows).toEqual([
      ['上海', '3', '连开'],
      ['深圳', '2', '秒罄'],
    ]);
  });

  it('生成图表卡片并限制两张', async () => {
    const state = makeState();
    const chartArgs = {
      title: '单站场次',
      chart: {
        chartType: 'bar',
        labels: ['上海', '深圳'],
        series: [{ name: '场次', values: [3, 2] }],
      },
    };
    await executeAgentTool(call('render_data', chartArgs), makeInput(), state, searchDeps, 3);
    await executeAgentTool(call('render_data', chartArgs), makeInput(), state, searchDeps, 3);
    const output = await executeAgentTool(
      call('render_data', chartArgs),
      makeInput(),
      state,
      searchDeps,
      3,
    );
    expect(state.generatedData).toHaveLength(2);
    expect(output).toContain('上限');

    const item = state.generatedData[0]!;
    expect(item.data.kind).toBe('chart');
    if (item.data.kind !== 'chart') throw new Error('expected chart');
    expect(item.data.chartType).toBe('bar');
    expect(item.data.labels).toEqual(['上海', '深圳']);
  });
});

describe('executeAgentTool · propose_followups', () => {
  it('清洗追问并限制 3 条', async () => {
    const state = makeState();
    await executeAgentTool(
      call('propose_followups', { questions: ['a', 'b', 'c', 'd', 3] }),
      makeInput(),
      state,
      searchDeps,
      3,
    );
    expect(state.followUps).toEqual(['a', 'b', 'c']);
  });
});

describe('buildAgentSystemPrompt', () => {
  it('注入画像、资料清单与检索上限', () => {
    const prompt = buildAgentSystemPrompt(
      makeInput({
        profile: '- 关注天文',
        materials: [{ id: 1, item: imageMaterial }],
        maxSearches: 2,
        maxPerSearch: 8,
      }),
    );
    expect(prompt).toContain('用户关注画像');
    expect(prompt).toContain('- 关注天文');
    expect(prompt).toContain('1. 图片资料');
    expect(prompt).toContain('最多 2 次');
    expect(prompt).toContain('每次最多保留 8 条');
  });

  it('资料关联度为 0 时不列资料清单', () => {
    const prompt = buildAgentSystemPrompt(
      makeInput({
        materials: [{ id: 1, item: imageMaterial }],
        materialAffinity: 0,
      }),
    );
    expect(prompt).not.toContain('【会话资料');
  });
});

describe('runAgent', () => {
  it('工具循环后输出回答、来源与检索状态', async () => {
    let calls = 0;
    const complete = async (messages: ChatMessage[], tools: ChatTool[]) => {
      calls += 1;
      if (calls === 1) {
        expect(tools.map((tool) => tool.function.name)).toContain('search');
        expect(messages[0]!.role).toBe('system');
        return {
          content: '',
          toolCalls: [call('search', { query: '黑洞 定义', limit: 5 })],
        };
      }
      return { content: '黑洞是时空曲率极大的天体 [1]。', toolCalls: [] };
    };

    const run = await runAgent(settings, makeInput(), {
      search: async () => ({
        items: [article('a1', 'https://example.com/a1')],
        errors: [],
      }),
      complete,
    });

    expect(run.result.searched).toBe(true);
    expect(run.result.items).toHaveLength(1);
    expect(run.result.effectiveQuery).toBe('黑洞 定义');
    expect(run.result.answer?.answer).toContain('[1]');
    expect(run.result.answer?.sources).toEqual([
      { index: 1, title: '文章a1', url: 'https://example.com/a1', source: '测试' },
    ]);
    expect(run.result.memoryRecorded).toBe(false);
  });

  it('render_data 生成的卡片进入结果列表', async () => {
    let calls = 0;
    const complete = async () => {
      calls += 1;
      if (calls === 1) {
        return {
          content: '',
          toolCalls: [
            call('render_data', {
              title: '票房速览',
              table: { columns: ['城市', '票房'], rows: [['上海', '—']] },
            }),
          ],
        };
      }
      return { content: '公开数据有限，先汇总已知场次。', toolCalls: [] };
    };

    const run = await runAgent(settings, makeInput({ query: '演唱会票房整理' }), { complete });
    expect(run.result.searched).toBe(false);
    expect(
      run.result.items.some((item) => item.intent === 'data' && item.provider === 'agent'),
    ).toBe(true);
  });
});
