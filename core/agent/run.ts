import type { Settings } from '../../shared/storage';
import type { AnswerResult } from '../answer/generate';
import { buildSources } from '../answer/generate';
import {
  chatCompletion,
  chatCompletionWithTools,
  type ChatMessage,
  type ChatTool,
  type ToolChatResponse,
} from '../llm/chat';
import type { ContentItem, Intent, SearchResult } from '../types';
import { searchByIntent } from '../search/registry';
import { maxMaterialsForAffinity } from '../intent/prompt';
import { buildAgentSystemPrompt } from './prompt';
import {
  buildAgentTools,
  executeAgentTool,
  type AgentDeps,
  type AgentInput,
  type AgentToolState,
} from './tools';

export interface AgentResult {
  intent: Intent;
  effectiveQuery: string;
  searched: boolean;
  items: ContentItem[];
  searchErrors: SearchResult['errors'];
  answer?: AnswerResult;
  memoryRecorded: boolean;
}

export interface AgentRunResult {
  result: AgentResult;
  touchedMemoryTimestamps: number[];
}

export interface AgentRunDeps {
  search?: (query: string, intent: Intent) => Promise<SearchResult>;
  complete?: (messages: ChatMessage[], tools: ChatTool[]) => Promise<ToolChatResponse>;
}

const MAX_AGENT_STEPS = 5;
const MAX_HISTORY_TURNS = 3;
const MAX_HISTORY_ANSWER_CHARS = 320;

function hasImagePart(message: ChatMessage): boolean {
  return (
    Array.isArray(message.content) &&
    message.content.some((part) => part.type === 'image_url')
  );
}

function stripImages(message: ChatMessage): ChatMessage {
  if (!Array.isArray(message.content)) return message;
  const text = message.content
    .map((part) =>
      part.type === 'text' ? part.text : '（图片无法查看，请根据文字信息回答）',
    )
    .join('\n');
  return { ...message, content: text };
}

export async function runAgent(
  settings: Settings,
  input: AgentInput,
  deps: AgentRunDeps = {},
): Promise<AgentRunResult> {
  const materialCap = maxMaterialsForAffinity(input.materialAffinity);
  const tools = buildAgentTools(input, materialCap);
  const toolDeps: AgentDeps = { search: deps.search ?? searchByIntent };
  const complete =
    deps.complete ??
    ((messages: ChatMessage[], toolList: ChatTool[]) =>
      chatCompletionWithTools(settings, messages, toolList, 800));

  const state: AgentToolState = {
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

  const messages: ChatMessage[] = [
    { role: 'system', content: buildAgentSystemPrompt(input) },
  ];
  for (const turn of input.history.slice(-MAX_HISTORY_TURNS)) {
    messages.push({ role: 'user', content: turn.query });
    messages.push({
      role: 'assistant',
      content: turn.answer.replace(/\[\d+\]/g, '').slice(0, MAX_HISTORY_ANSWER_CHARS),
    });
  }
  messages.push({ role: 'user', content: input.query });

  let finalText = '';
  for (let step = 0; step < MAX_AGENT_STEPS; step += 1) {
    let response: ToolChatResponse;
    try {
      response = await complete(messages, tools);
    } catch (error) {
      if (!messages.some(hasImagePart)) throw error;
      console.warn('[AISearch] 图片输入失败，回退纯文本 agent:', error);
      response = await complete(messages.map(stripImages), tools);
    }

    if (response.toolCalls.length === 0) {
      finalText = response.content.trim();
      break;
    }

    console.info(
      '[AISearch] agent 工具调用:',
      response.toolCalls
        .map((call) => `${call.function.name}(${call.function.arguments})`)
        .join(' | '),
    );

    messages.push({
      role: 'assistant',
      content: response.content || '',
      tool_calls: response.toolCalls,
    });
    for (const call of response.toolCalls) {
      const toolResult = await executeAgentTool(call, input, state, toolDeps, materialCap);
      messages.push({ role: 'tool', tool_call_id: call.id, content: toolResult });
    }
    if (state.pendingImageParts.length > 0) {
      messages.push({ role: 'user', content: state.pendingImageParts.splice(0) });
    }
  }

  if (!finalText) {
    messages.push({
      role: 'user',
      content: '（请基于以上已获得的信息直接给出最终回答，不要再调用工具。）',
    });
    finalText = (await chatCompletion(settings, messages, 800)).trim();
  }
  if (!finalText) throw new Error('AI 未给出回答');

  const sources = buildSources(state.items, 8);
  return {
    result: {
      intent: state.primaryIntent ?? 'article',
      effectiveQuery: state.effectiveQuery ?? input.query,
      searched: state.searches > 0,
      items: [...state.generatedData, ...state.items],
      searchErrors: state.searchErrors,
      answer: {
        answer: finalText,
        followUps: state.followUps,
        sources: sources.map(({ index, title, url, source }) => ({ index, title, url, source })),
        materialsUsed: state.usedMaterials.length,
        materialTitles: state.usedMaterials.map(({ item }) => item.title),
      },
      memoryRecorded: false,
    },
    touchedMemoryTimestamps: state.touchedMemoryTimestamps,
  };
}
