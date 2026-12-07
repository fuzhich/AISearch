import type { Settings } from '../../shared/storage';

export type ChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface ChatToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export interface ChatTool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | ChatContentPart[] | null;
  tool_calls?: ChatToolCall[];
  tool_call_id?: string;
}

interface ChatCompletionUsage {
  prompt_cache_hit_tokens?: number;
  prompt_cache_miss_tokens?: number;
}

interface ChatCompletionMessagePayload {
  content?: string | null;
  tool_calls?: ChatToolCall[];
}

interface ChatCompletionResponse {
  choices?: { message?: ChatCompletionMessagePayload }[];
  usage?: ChatCompletionUsage;
}

async function requestChatCompletion(
  settings: Settings,
  messages: ChatMessage[],
  maxTokens: number,
  options: { tools?: ChatTool[]; toolChoice?: 'auto' | 'none' } = {},
): Promise<ChatCompletionMessagePayload> {
  const baseUrl = settings.baseUrl.replace(/\/+$/, '');
  const body: Record<string, unknown> = {
    model: settings.model,
    temperature: 0,
    max_tokens: maxTokens,
    messages,
  };
  if (options.tools && options.tools.length > 0) {
    body.tools = options.tools;
    body.tool_choice = options.toolChoice ?? 'auto';
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey}`,
    },
    body: JSON.stringify(body),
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
  return data.choices?.[0]?.message ?? {};
}

export async function chatCompletion(
  settings: Settings,
  messages: ChatMessage[],
  maxTokens = 1024,
): Promise<string> {
  const message = await requestChatCompletion(settings, messages, maxTokens);
  const content = message.content;
  if (typeof content !== 'string' || !content.trim()) throw new Error('LLM 响应缺少内容');
  return content;
}

export interface ToolChatResponse {
  content: string;
  toolCalls: ChatToolCall[];
}

export async function chatCompletionWithTools(
  settings: Settings,
  messages: ChatMessage[],
  tools: ChatTool[],
  maxTokens = 1024,
): Promise<ToolChatResponse> {
  const message = await requestChatCompletion(settings, messages, maxTokens, {
    tools,
    toolChoice: 'auto',
  });
  const content = typeof message.content === 'string' ? message.content : '';
  const rawCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
  const toolCalls = rawCalls.filter(
    (call) =>
      typeof call?.id === 'string' &&
      typeof call?.function?.name === 'string' &&
      typeof call?.function?.arguments === 'string',
  );
  if (!content.trim() && toolCalls.length === 0) throw new Error('LLM 响应缺少内容');
  return { content, toolCalls };
}
