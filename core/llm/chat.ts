import type { Settings } from '../../shared/storage';

export type ChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | ChatContentPart[];
}

interface ChatCompletionUsage {
  prompt_cache_hit_tokens?: number;
  prompt_cache_miss_tokens?: number;
}

interface ChatCompletionResponse {
  choices?: { message?: { content?: string } }[];
  usage?: ChatCompletionUsage;
}

export async function chatCompletion(
  settings: Settings,
  messages: ChatMessage[],
  maxTokens = 1024,
): Promise<string> {
  const baseUrl = settings.baseUrl.replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey}`,
    },
    body: JSON.stringify({
      model: settings.model,
      temperature: 0,
      max_tokens: maxTokens,
      messages,
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) throw new Error(`LLM 请求失败: HTTP ${response.status}`);

  const data = (await response.json()) as ChatCompletionResponse;
  const usage = data.usage;
  if (usage && typeof usage.prompt_cache_hit_tokens === 'number') {
    console.info(
      `[AISearch] LLM 前缀缓存命中 ${usage.prompt_cache_hit_tokens} tokens，未命中 ${usage.prompt_cache_miss_tokens ?? 0} tokens`,
    );
  }
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new Error('LLM 响应缺少内容');
  return content;
}
