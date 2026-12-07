import type { ChatContentPart, ChatTool, ChatToolCall } from '../llm/chat';
import {
  INTENTS,
  INTENT_LABELS,
  type ChartType,
  type ContentItem,
  type DataItem,
  type Intent,
  type SearchResult,
} from '../types';
import type { SearchRecord } from '../intent/context';
import { selectContextRecords } from '../intent/context';
import type { AnswerSource } from '../answer/generate';
import { buildSources } from '../answer/generate';
import { mergeItems } from '../search/merge';
import { classifyByRules } from '../intent/rules';

export interface AgentMaterial {
  /** 1 起始的会话资料编号（与 UI 中资料顺序一致） */
  id: number;
  item: ContentItem;
}

export interface AgentInput {
  query: string;
  history: { query: string; answer: string }[];
  profile: string;
  /** 搜索记忆候选（新→旧） */
  memories: SearchRecord[];
  materials: AgentMaterial[];
  contextWindow: number;
  materialAffinity: number;
  /** 本次最多调用 search 的次数 */
  maxSearches: number;
  /** 每次 search 最多保留条数 */
  maxPerSearch: number;
  /** 合并后的结果总数上限 */
  maxTotalItems: number;
}

export interface AgentToolState {
  items: ContentItem[];
  /** AI 通过 render_data 生成的数据卡（表格/图表） */
  generatedData: DataItem[];
  sources: AnswerSource[];
  searchErrors: SearchResult['errors'];
  searches: number;
  usedMaterials: AgentMaterial[];
  followUps: string[];
  pendingImageParts: ChatContentPart[];
  touchedMemoryTimestamps: number[];
  primaryIntent?: Intent;
  effectiveQuery?: string;
}

export interface AgentDeps {
  search: (query: string, intent: Intent) => Promise<SearchResult>;
}

function isIntent(value: unknown): value is Intent {
  return typeof value === 'string' && (INTENTS as string[]).includes(value);
}

function materialImageUrl(item: ContentItem): string | null {
  const url =
    item.intent === 'image'
      ? (item.thumbnailUrl ?? item.imageUrl)
      : item.intent === 'video'
        ? item.coverUrl
        : undefined;
  return typeof url === 'string' && /^https?:\/\//.test(url) ? url : null;
}

export function buildAgentTools(input: AgentInput, materialCap: number): ChatTool[] {
  const tools: ChatTool[] = [
    {
      type: 'function',
      function: {
        name: 'search',
        description: `检索互联网内容（文章/图片/视频/音乐/地图地点/数据图表），返回带摘要的结果列表。最多调用 ${input.maxSearches} 次；复杂需求可拆成多个子查询分次检索，简单问题一次即可。`,
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: '可直接交给搜索引擎的独立查询，不要包含"搜索""帮我查"等字样' },
            intent: {
              type: 'string',
              enum: [...INTENTS],
              description: '要检索的内容类型，默认 article；图片 image，视频 video，音乐 audio，地点 map，数据图表 data（汇率/天气/GDP/统计走势）',
            },
            limit: {
              type: 'integer',
              minimum: 3,
              maximum: 15,
              description: `本次保留条数，默认 ${input.maxPerSearch}`,
            },
          },
          required: ['query'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'recall_memory',
        description: '查看用户过去的搜索记忆（相关度与时间排序），用于理解用户偏好或上文相关话题。',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: '想回忆的主题；留空则返回最近的记忆' },
          },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'render_data',
        description:
          '把已经查到的具体数字整理成数据卡片（表格或图表），用于展示榜单、场次、票房、人数、价格、排名等。数据必须来自 search 结果或用户消息，禁止编造；用 source 注明来源与口径（如"博主统计，非官方"）。最多生成 2 张数据卡；表格最多 6 列 30 行，图表支持 line/bar/area/pie。',
        parameters: {
          type: 'object',
          properties: {
            title: { type: 'string', description: '卡片标题（不超过 30 字）' },
            summary: { type: 'string', description: '一句话摘要或口径说明' },
            source: { type: 'string', description: '数据来源与口径，如"微博博主统计，非官方"' },
            table: {
              type: 'object',
              properties: {
                columns: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '表头，1-6 列',
                },
                rows: {
                  type: 'array',
                  items: { type: 'array', items: { type: 'string' } },
                  description: '表格行，每行与表头等长，最多 30 行',
                },
              },
              required: ['columns', 'rows'],
            },
            chart: {
              type: 'object',
              properties: {
                chartType: { type: 'string', enum: ['line', 'bar', 'area', 'pie'] },
                labels: { type: 'array', items: { type: 'string' } },
                series: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      values: { type: 'array', items: { type: 'number' } },
                    },
                    required: ['name', 'values'],
                  },
                },
                unit: { type: 'string' },
              },
              required: ['chartType', 'labels', 'series'],
            },
          },
          required: ['title'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'propose_followups',
        description: '在最终回答前登记 2-3 个用户可能继续追问的简短问题。',
        parameters: {
          type: 'object',
          properties: {
            questions: {
              type: 'array',
              items: { type: 'string' },
              description: '2-3 个追问，每条不超过 18 字',
            },
          },
          required: ['questions'],
        },
      },
    },
  ];

  if (input.materials.length > 0 && materialCap > 0) {
    tools.splice(2, 0, {
      type: 'function',
      function: {
        name: 'use_materials',
        description: `选用用户拖入本次会话的资料（图片或文字片段），最多 ${materialCap} 条。仅当问题与资料相关或用户明确指代资料时调用；回答中不要提及"资料库"。`,
        parameters: {
          type: 'object',
          properties: {
            ids: {
              type: 'array',
              items: { type: 'integer' },
              description: `资料编号（1 起始），可选：${input.materials.map((material) => material.id).join('、')}`,
            },
          },
          required: ['ids'],
        },
      },
    });
  }

  return tools;
}

export async function executeAgentTool(
  call: ChatToolCall,
  input: AgentInput,
  state: AgentToolState,
  deps: AgentDeps,
  materialCap: number,
): Promise<string> {
  let args: Record<string, unknown>;
  try {
    args = JSON.parse(call.function.arguments) as Record<string, unknown>;
  } catch {
    return `工具参数解析失败，请使用合法 JSON。`;
  }

  const name = call.function.name;
  if (name === 'search') return runSearchTool(args, input, state, deps);
  if (name === 'recall_memory') return runRecallMemoryTool(args, input, state);
  if (name === 'use_materials') return runUseMaterialsTool(args, input, state, materialCap);
  if (name === 'render_data') return runRenderDataTool(args, state);
  if (name === 'propose_followups') return runProposeFollowUpsTool(args, state);
  return `未知工具：${name}`;
}

async function runSearchTool(
  args: Record<string, unknown>,
  input: AgentInput,
  state: AgentToolState,
  deps: AgentDeps,
): Promise<string> {
  if (state.searches >= input.maxSearches) {
    return `本次检索次数已达上限（${input.maxSearches} 次），请基于现有信息回答。`;
  }

  const query = typeof args.query === 'string' ? args.query.trim().slice(0, 120) : '';
  if (!query) return '缺少 query 参数。';

  const rawIntent = isIntent(args.intent) ? args.intent : 'article';
  const ruleIntent = classifyByRules(query).intent;
  const supplementalIntent =
    rawIntent === 'article' &&
    (ruleIntent === 'audio' || ruleIntent === 'map' || ruleIntent === 'data')
      ? ruleIntent
      : null;
  const intent = supplementalIntent ?? rawIntent;

  const rawLimit = Number(args.limit);
  const limit = Math.min(
    15,
    Math.max(3, Math.round(Number.isFinite(rawLimit) ? rawLimit : input.maxPerSearch)),
  );

  state.searches += 1;
  if (!state.primaryIntent) {
    state.primaryIntent = intent;
    state.effectiveQuery = query;
  }

  // 音乐查询只给音乐卡：误标为 article 时直接用 audio 检索，不再混入文章
  const primaryIntent = supplementalIntent === 'audio' ? 'audio' : rawIntent;
  const result = await deps.search(query, primaryIntent);
  const supplement =
    supplementalIntent && supplementalIntent !== 'audio'
      ? await deps.search(query, supplementalIntent)
      : null;
  state.searchErrors.push(...result.errors, ...(supplement?.errors ?? []));

  const combined = [...result.items, ...(supplement?.items ?? [])];
  const added = prioritizeByIntent(combined, intent, Math.min(limit, input.maxPerSearch));
  state.items = mergeItems([state.items, added], input.maxTotalItems);
  state.sources = buildSources(state.items, 8);

  const lines = added.map((item) => {
    const sourceIndex =
      item.intent === 'article'
        ? state.sources.findIndex((source) => source.url === item.url) + 1
        : 0;
    const prefix = sourceIndex > 0 ? `[${sourceIndex}] ` : '- ';
    const excerpt =
      item.intent === 'article' && item.excerpt ? `\n   摘要：${item.excerpt.slice(0, 160)}` : '';
    return `${prefix}${item.title}（${item.source}，${INTENT_LABELS[item.intent]}）${excerpt}`;
  });

  const lacksNative =
    (intent === 'audio' || intent === 'map' || intent === 'data') &&
    !added.some((item) => item.intent === intent);
  const missingHint = !lacksNative
    ? ''
    : intent === 'map'
      ? '\n（地图资源暂无结果：需在设置 → 数据源配置高德地图 Key；以下为网页索引）'
      : intent === 'data'
        ? '\n（数据源暂无结果：可尝试汇率、天气、GDP、人口等数据类查询；以下为网页索引）'
        : '\n（音乐资源暂无结果：以下为网页索引，可换英文曲名/歌手再试）';

  const supplementNote = supplementalIntent
    ? `（该查询属于${INTENT_LABELS[supplementalIntent]}类，已自动补充${INTENT_LABELS[supplementalIntent]}资源检索）`
    : '';
  const header = `检索「${query}」（${INTENT_LABELS[intent]}）返回 ${added.length} 条，当前合计 ${state.items.length} 条。${supplementNote}`;
  return `${header}\n${lines.join('\n') || '（本次没有检索到结果）'}${missingHint}`;
}

/** 按意图优先并把资源卡与索引卡交错保留，避免条数截断把原生资源全部切掉 */
export function prioritizeByIntent(
  items: ContentItem[],
  intent: Intent,
  limit: number,
): ContentItem[] {
  const native = items.filter((item) => item.intent === intent);
  const others = items.filter((item) => item.intent !== intent);
  if (native.length === 0 || others.length === 0) return items.slice(0, limit);

  const picked: ContentItem[] = [];
  let nativeIndex = 0;
  let otherIndex = 0;
  while (picked.length < limit && (nativeIndex < native.length || otherIndex < others.length)) {
    if (nativeIndex < native.length) picked.push(native[nativeIndex]!);
    if (picked.length < limit && otherIndex < others.length) picked.push(others[otherIndex]!);
    nativeIndex += 1;
    otherIndex += 1;
  }
  return picked;
}

function runRecallMemoryTool(
  args: Record<string, unknown>,
  input: AgentInput,
  state: AgentToolState,
): string {
  const query = typeof args.query === 'string' ? args.query.trim() : '';
  const budget = Math.max(1, Math.min(10, input.contextWindow));

  let picked: SearchRecord[];
  if (query) {
    const tokens = query.split(/\s+/).filter(Boolean);
    const score = (record: SearchRecord) =>
      tokens.some((token) => record.effectiveQuery.includes(token)) ? 1 : 0;
    picked = [...input.memories].sort((a, b) => score(b) - score(a) || b.timestamp - a.timestamp);
    picked = picked.slice(0, budget);
  } else {
    picked = selectContextRecords(input.memories, budget);
  }

  if (picked.length === 0) return '没有可用的搜索记忆。';
  state.touchedMemoryTimestamps.push(...picked.map((record) => record.timestamp));
  const lines = picked.map(
    (record) => `- ${record.effectiveQuery.trim()}（${INTENT_LABELS[record.intent]}）`,
  );
  return `用户的搜索记忆：\n${lines.join('\n')}`;
}

function runUseMaterialsTool(
  args: Record<string, unknown>,
  input: AgentInput,
  state: AgentToolState,
  materialCap: number,
): string {
  if (materialCap <= 0 || input.materials.length === 0) {
    return '本次不允许引用用户资料，请直接回答。';
  }

  const rawIds = Array.isArray(args.ids) ? args.ids : [];
  const picked: AgentMaterial[] = [];
  for (const raw of rawIds) {
    const id = Number(raw);
    if (!Number.isInteger(id)) continue;
    const material = input.materials.find((entry) => entry.id === id);
    if (!material || picked.some((entry) => entry.id === id)) continue;
    picked.push(material);
    if (picked.length >= materialCap) break;
  }

  if (picked.length === 0) {
    return `没有找到这些资料。可选编号：${input.materials.map((material) => material.id).join('、')}。`;
  }

  for (const material of picked) {
    if (!state.usedMaterials.some((entry) => entry.id === material.id)) {
      state.usedMaterials.push(material);
    }
  }

  const lines = picked.map(({ item }) => {
    if (item.intent === 'article' && item.excerpt) {
      return `- ${item.title}（${item.source}）：${item.excerpt.slice(0, 200)}`;
    }
    if (item.intent === 'image') return `- ${item.title}（图片，随后附上图片内容）`;
    return `- ${item.title}（${item.source}）`;
  });

  const imageParts: ChatContentPart[] = [];
  for (const { item } of picked) {
    const url = materialImageUrl(item);
    if (!url) continue;
    imageParts.push({ type: 'text', text: `资料图片「${item.title}」：` });
    imageParts.push({ type: 'image_url', image_url: { url } });
  }
  if (imageParts.length > 0) state.pendingImageParts = imageParts;

  return `已选用以下资料，回答时自然使用，不要提及"资料库"或"收藏"：\n${lines.join('\n')}`;
}

function runProposeFollowUpsTool(args: Record<string, unknown>, state: AgentToolState): string {
  const questions = Array.isArray(args.questions) ? args.questions : [];
  state.followUps = questions
    .filter((question): question is string => typeof question === 'string')
    .map((question) => question.trim())
    .filter(Boolean)
    .slice(0, 3);
  return '已记录追问建议。';
}

function isChartType(value: unknown): value is ChartType {
  return value === 'line' || value === 'bar' || value === 'area' || value === 'pie';
}

function toText(value: unknown, maxLength: number): string {
  if (typeof value === 'string') return value.trim().slice(0, maxLength);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function toTextArray(value: unknown, limit: number, maxLength: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => toText(item, maxLength))
    .filter(Boolean)
    .slice(0, limit);
}

function runRenderDataTool(args: Record<string, unknown>, state: AgentToolState): string {
  if (state.generatedData.length >= 2) {
    return '已生成 2 张数据卡，达到上限；请基于现有卡片作答。';
  }

  const title = toText(args.title, 40);
  if (!title) return 'render_data 缺少 title。';

  const base = {
    intent: 'data' as const,
    provider: 'agent' as const,
    id: `agent-data-${state.generatedData.length + 1}`,
    title,
    url: '',
    source: toText(args.source, 60) || 'AI 整理',
    summary: toText(args.summary, 120) || undefined,
  };

  const table = args.table as Record<string, unknown> | undefined;
  if (table && typeof table === 'object') {
    const columns = toTextArray(table.columns, 6, 24);
    const rawRows = Array.isArray(table.rows) ? table.rows.slice(0, 30) : [];
    const rows = rawRows
      .filter((row): row is unknown[] => Array.isArray(row))
      .map((row) => columns.map((_, index) => toText(row[index], 40)))
      .filter((row) => row.some((cell) => cell !== ''));

    if (columns.length > 0 && rows.length > 0) {
      state.generatedData.push({ ...base, data: { kind: 'table', columns, rows } });
      return '已生成表格卡片。最终回答中简要说明来源与口径即可，不要复述整张表。';
    }
  }

  const chart = args.chart as Record<string, unknown> | undefined;
  if (chart && typeof chart === 'object') {
    const labels = toTextArray(chart.labels, 30, 16);
    const rawSeries = Array.isArray(chart.series) ? chart.series.slice(0, 4) : [];
    const series = rawSeries
      .map((entry) => {
        const item = entry as Record<string, unknown>;
        const name = toText(item.name, 24) || '数值';
        const values = Array.isArray(item.values)
          ? item.values
              .slice(0, labels.length)
              .map((value) => (typeof value === 'number' && Number.isFinite(value) ? value : Number(value)))
              .filter((value): value is number => Number.isFinite(value))
          : [];
        return { name, values };
      })
      .filter((item) => labels.length > 0 && item.values.length === labels.length);

    if (labels.length > 0 && series.length > 0) {
      state.generatedData.push({
        ...base,
        data: {
          kind: 'chart',
          chartType: isChartType(chart.chartType) ? chart.chartType : 'bar',
          labels,
          series,
          unit: toText(chart.unit, 12) || undefined,
        },
      });
      return '已生成图表卡片。最终回答中简要说明来源与口径即可。';
    }
  }

  return 'render_data 需要合法的 table（columns/rows）或 chart（chartType/labels/series）参数。';
}
