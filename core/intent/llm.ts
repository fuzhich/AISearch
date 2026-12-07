import type { IntentResult } from '../types';
import type { Settings } from '../../shared/storage';
import type { SearchRecord } from './context';
import { parseLlmIntent } from './schema';
import { SYSTEM_PROMPT, buildMemoryPrompt } from './prompt';
import { chatCompletion } from '../llm/chat';

export interface MemoryContext {
  profile: string;
  candidates: SearchRecord[];
  savedImages: string[];
}

export async function classifyWithLlm(
  query: string,
  settings: Settings,
  memory: MemoryContext,
): Promise<IntentResult> {
  const content = await chatCompletion(settings, [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: buildMemoryPrompt(query, memory.profile, memory.candidates, memory.savedImages),
    },
  ]);
  return parseLlmIntent(content);
}
