import type { Settings } from '../../shared/storage';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface ChatCompletionResponse {
  choices?: { message?: { content?: string } }[];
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
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new Error('LLM 响应缺少内容');
  return content;
}
