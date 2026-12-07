import type { Settings } from '../../shared/storage';
import type { SearchRecord } from '../intent/context';
import { chatCompletion, type ChatMessage } from '../llm/chat';

const SUMMARY_SYSTEM_PROMPT = `你是用户兴趣总结器。根据用户的搜索历史，用中文总结其近期关注的主题与搜索偏好。
要求：3-5 条短句，每条一行，以「- 」开头；只输出总结列表，不要任何解释或额外文字。`;

export function buildSummaryPrompt(records: SearchRecord[]): string {
  const lines = records
    .slice(0, 30)
    .map((record) => record.effectiveQuery.trim())
    .filter(Boolean)
    .map((query) => `- ${query}`)
    .join('\n');
  return `用户最近的搜索记忆（新→旧）：\n${lines || '（无记录）'}\n\n请总结该用户近期关注的主题与搜索偏好。`;
}

export async function summarizeMemory(settings: Settings, records: SearchRecord[]): Promise<string> {
  const messages: ChatMessage[] = [
    { role: 'system', content: SUMMARY_SYSTEM_PROMPT },
    { role: 'user', content: buildSummaryPrompt(records) },
  ];
  return (await chatCompletion(settings, messages, 512)).trim();
}
