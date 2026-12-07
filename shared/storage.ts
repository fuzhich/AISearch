import { browser } from 'wxt/browser';

export interface Settings {
  provider: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export const PROVIDER_PRESETS = [
  { id: 'off', label: '不使用 LLM（仅规则识别）', baseUrl: '', model: '' },
  { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { id: 'zhipu', label: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
  { id: 'dashscope', label: '阿里百炼（通义千问）', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-turbo' },
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
] as const;

export const DEFAULT_SETTINGS: Settings = {
  provider: 'off',
  baseUrl: '',
  apiKey: '',
  model: '',
};

export async function getSettings(): Promise<Settings> {
  const stored = await browser.storage.local.get('settings');
  return { ...DEFAULT_SETTINGS, ...(stored.settings as Partial<Settings> | undefined) };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await browser.storage.local.set({ settings });
}
