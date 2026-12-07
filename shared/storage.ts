import { browser } from 'wxt/browser';

export interface Settings {
  provider: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  memoryEnabled: boolean;
  /** 传给 LLM 的最近记忆条数（上下文窗口） */
  contextWindow: number;
  /** Pexels 免费 API Key（可选，视频兜底源） */
  pexelsApiKey: string;
  /** 资料关联程度 0-100：越高越容易引用资料（0 关闭引用，最多引用 3 条） */
  materialAffinity: number;
  /** 是否启用多轮检索（AI 规划子查询） */
  multiSearchEnabled: boolean;
  /** 多轮检索的最大轮数（1-3） */
  searchMaxRounds: number;
  /** 每轮最多保留条数（3-15） */
  searchMaxPerRound: number;
  /** 是否使用 DeepSeek 联网搜索（独立 Search API，仅 DeepSeek 服务商生效） */
  deepseekSearchEnabled: boolean;
  /** 高德地图 Web 服务 Key（可选，地图意图渲染依赖它） */
  amapKey: string;
  /** 是否为文章卡片抓取网页配图（需要 optional <all_urls> 权限） */
  articleImagesEnabled: boolean;
}

export interface ProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
  models: string[];
}

export const PROVIDER_PRESETS: readonly ProviderPreset[] = [
  { id: 'off', label: '不使用 LLM（仅规则识别）', baseUrl: '', models: [] },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    models: ['deepseek-flash', 'deepseek-v4-flash', 'deepseek-v4-pro'],
  },
  {
    id: 'zhipu',
    label: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    models: ['glm-4.7-flash', 'glm-4.7', 'glm-4-flash', 'glm-4.6'],
  },
  {
    id: 'dashscope',
    label: '阿里百炼（千问）',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: ['qwen-flash', 'qwen3.7-flash', 'qwen-plus', 'qwen3.8-max'],
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    models: ['gpt-5.4-mini', 'gpt-5.4-nano', 'gpt-4.1-mini', 'gpt-5.4'],
  },
];

export const DEFAULT_SETTINGS: Settings = {
  provider: 'off',
  baseUrl: '',
  apiKey: '',
  model: '',
  memoryEnabled: true,
  contextWindow: 5,
  pexelsApiKey: '',
  materialAffinity: 50,
  multiSearchEnabled: true,
  searchMaxRounds: 3,
  searchMaxPerRound: 10,
  deepseekSearchEnabled: true,
  amapKey: '',
  articleImagesEnabled: false,
};

export async function getSettings(): Promise<Settings> {
  const stored = await browser.storage.local.get('settings');
  return { ...DEFAULT_SETTINGS, ...(stored.settings as Partial<Settings> | undefined) };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await browser.storage.local.set({ settings });
}

export interface MuncherPosition {
  x: number;
  y: number;
}

const MUNCHER_KEY = 'muncherPosition';

export async function getMuncherPosition(): Promise<MuncherPosition | null> {
  const stored = await browser.storage.local.get(MUNCHER_KEY);
  const position = stored[MUNCHER_KEY] as MuncherPosition | undefined;
  if (!position || typeof position.x !== 'number' || typeof position.y !== 'number') return null;
  return position;
}

export async function saveMuncherPosition(position: MuncherPosition): Promise<void> {
  await browser.storage.local.set({ [MUNCHER_KEY]: position });
}
