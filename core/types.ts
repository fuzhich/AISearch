export type Intent =
  | 'article'
  | 'image'
  | 'video'
  | 'audio'
  | 'map'
  | 'data'
  | 'site'
  | 'download';

export const INTENTS: Intent[] = [
  'article',
  'image',
  'video',
  'audio',
  'map',
  'data',
  'site',
  'download',
];

export const INTENT_LABELS: Record<Intent, string> = {
  article: '文章',
  image: '图片',
  video: '视频',
  audio: '音乐',
  map: '地图',
  data: '数据',
  site: '网站',
  download: '下载资源',
};

export interface IntentResult {
  intent: Intent;
  confidence: number;
  source: 'llm' | 'rule';
  reason?: string;
  /** 结合上下文改写后的独立查询（LLM 模式） */
  rewrittenQuery?: string;
  /** 是否承接了历史搜索上下文（LLM 模式） */
  usedContext?: boolean;
  /** 本次识别可用的上下文查询（旧→新），用于 UI 展示 */
  contextQueries?: string[];
  /** LLM 本次选用的候选记忆编号（从 1 开始，对应 contextQueries 顺序） */
  usedMemoryIds?: number[];
  /** LLM 本次选用的资料编号（从 1 开始，对应会话资料列表顺序；无关资料不应出现） */
  usedMaterialIds?: number[];
  /** 本次查询是否已写入记忆 */
  memoryRecorded?: boolean;
  /** 是否为可直接作答的问答型查询（由分类器判断） */
  answerable?: boolean;
  /** 是否需要联网搜索（闲聊、依赖上文/资料的追问、创作类请求可跳过） */
  needsSearch?: boolean;
}

interface BaseItem {
  id: string;
  title: string;
  url: string;
  source: string;
}

export interface ArticleItem extends BaseItem {
  intent: 'article';
  excerpt?: string;
  /** 网页配图（og:image 等，需用户授权后抓取） */
  imageUrl?: string;
}

export interface ImageItem extends BaseItem {
  intent: 'image';
  imageUrl: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
}

export interface VideoItem extends BaseItem {
  intent: 'video';
  provider: 'bilibili' | 'pexels';
  embedUrl?: string;
  /** 直链 mp4（Pexels 等），用 video 标签播放 */
  videoUrl?: string;
  coverUrl?: string;
  author?: string;
  duration?: string;
  viewCount?: number;
}

export interface AudioItem extends BaseItem {
  intent: 'audio';
  provider: 'audius';
  /** 可直接播放的音频地址 */
  audioUrl: string;
  coverUrl?: string;
  artist?: string;
  duration?: string;
}

export interface MapItem extends BaseItem {
  intent: 'map';
  provider: 'amap';
  lat: number;
  lon: number;
  address?: string;
  /** 高德静态地图图片地址 */
  mapImageUrl: string;
}

export type ChartType = 'line' | 'bar' | 'area' | 'pie';

export interface ChartSeries {
  name: string;
  values: number[];
  color?: string;
}

export interface DataChart {
  kind: 'chart';
  chartType: ChartType;
  labels: string[];
  series: ChartSeries[];
  unit?: string;
}

export interface DataTable {
  kind: 'table';
  columns: string[];
  rows: string[][];
}

export interface DataItem extends BaseItem {
  intent: 'data';
  provider: 'frankfurter' | 'open-meteo' | 'worldbank' | 'agent';
  /** 结构化图表或 AI 整理的表格 */
  data: DataChart | DataTable;
  summary?: string;
}

export interface SiteItem extends BaseItem {
  intent: 'site';
  domain: string;
}

export interface DownloadItem extends BaseItem {
  intent: 'download';
}

export type ContentItem =
  | ArticleItem
  | ImageItem
  | VideoItem
  | AudioItem
  | MapItem
  | DataItem
  | SiteItem
  | DownloadItem;

export interface SearchResult {
  items: ContentItem[];
  errors: { backend: string; message: string }[];
}
