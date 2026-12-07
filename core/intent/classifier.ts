import type { IntentResult } from '../types';
import type { Settings } from '../../shared/storage';
import { classifyByRules } from './rules';
import { classifyWithLlm } from './llm';

export async function classifyQuery(query: string, settings: Settings): Promise<IntentResult> {
  if (settings.provider !== 'off' && settings.apiKey && settings.baseUrl && settings.model) {
    try {
      return await classifyWithLlm(query, settings);
    } catch (error) {
      console.warn('[AISearch] LLM 意图识别失败，回退规则识别:', error);
    }
  }
  return classifyByRules(query);
}
