import type { IntentResult } from '../types';
import type { Settings } from '../../shared/storage';
import { parseLlmIntent } from './schema';
import { SYSTEM_PROMPT, buildContextUserPrompt } from './prompt';

interface ChatCompletionResponse {
  choices?: { message?: { content?: string } }[];
}

export async function classifyWithLlm(
  query: string,
  settings: Settings,
  history: string[],
): Promise<IntentResult> {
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
      max_tokens: 1024,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildContextUserPrompt(query, history) },
      ],
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) throw new Error(`LLM 请求失败: HTTP ${response.status}`);

  const data = (await response.json()) as ChatCompletionResponse;
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('LLM 响应缺少内容');
  return parseLlmIntent(content);
}
