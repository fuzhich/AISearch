import type { IntentResult } from '../types';
import type { Settings } from '../../shared/storage';
import type { MemoryContext } from './llm';
import { classifyByRules } from './rules';
import { classifyWithLlm } from './llm';

const EMPTY_MEMORY: MemoryContext = {
  profile: '',
  candidates: [],
  materials: [],
  budget: 5,
  materialAffinity: 50,
};

export async function classifyQuery(
  query: string,
  settings: Settings,
  memory: MemoryContext = EMPTY_MEMORY,
): Promise<IntentResult> {
  if (settings.provider !== 'off' && settings.apiKey && settings.baseUrl && settings.model) {
    try {
      return await classifyWithLlm(query, settings, memory);
    } catch (error) {
      console.warn('[AISearch] LLM 意图识别失败，回退规则识别:', error);
    }
  }
  return classifyByRules(query);
}
