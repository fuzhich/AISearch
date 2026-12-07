import { defineBackground } from 'wxt/utils/define-background';
import type { MessageResponse, ExtensionMessage } from '../shared/messaging';
import { getSettings } from '../shared/storage';
import {
  addMemory,
  getMaterials,
  getMemory,
  getMemoryProfile,
  saveMemoryProfile,
} from '../shared/memory';
import { selectContextRecords } from '../core/intent/context';
import { classifyQuery } from '../core/intent/classifier';
import { summarizeMemory } from '../core/memory/summarize';
import { answerQuestion } from '../core/answer/generate';
import { searchByIntent } from '../core/search/registry';

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    handleMessage(message as ExtensionMessage)
      .then(sendResponse)
      .catch((error: unknown) => {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        } satisfies MessageResponse<never>);
      });
    return true;
  });
});

async function handleMessage(message: ExtensionMessage): Promise<MessageResponse<unknown>> {
  switch (message?.type) {
    case 'classify': {
      return { ok: true, data: await handleClassify(message.query) };
    }
    case 'search': {
      const data = await searchByIntent(message.effectiveQuery, message.intent);
      return { ok: true, data };
    }
    case 'answer': {
      const settings = await getSettings();
      if (settings.provider === 'off' || !settings.apiKey || !settings.baseUrl || !settings.model) {
        return { ok: false, error: 'LLM 未启用' };
      }
      const profile = settings.memoryEnabled ? await getMemoryProfile() : '';
      const materials = settings.memoryEnabled
        ? (await getMaterials()).slice(0, 6).map((stored) => ({
            title: stored.item.title,
            source: stored.item.source,
            url: stored.item.url,
            excerpt: stored.item.intent === 'article' ? stored.item.excerpt : undefined,
          }))
        : [];
      const data = await answerQuestion(settings, message.query, message.items, {
        profile,
        materials,
        history: message.history ?? [],
      });
      return { ok: true, data };
    }
    case 'summarize-memory': {
      const settings = await getSettings();
      if (settings.provider === 'off' || !settings.apiKey || !settings.baseUrl || !settings.model) {
        return { ok: false, error: '请先在设置中启用 LLM，才能生成关注点摘要' };
      }
      const profile = await summarizeMemory(settings, await getMemory());
      await saveMemoryProfile(profile);
      return { ok: true, data: { profile } };
    }
    default:
      return { ok: false, error: `未知消息类型: ${JSON.stringify(message)}` };
  }
}

async function handleClassify(query: string) {
  const settings = await getSettings();

  const records = settings.memoryEnabled ? await getMemory() : [];
  const candidates = selectContextRecords(records, settings.contextWindow);
  const profile = settings.memoryEnabled ? await getMemoryProfile() : '';
  const materials = settings.memoryEnabled
    ? (await getMaterials()).slice(0, 5).map((stored) => `${stored.item.title}（${stored.item.source}）`)
    : [];

  const result = await classifyQuery(query, settings, { profile, candidates, materials });

  let memoryRecorded = false;
  if (settings.memoryEnabled && !/^demo$/i.test(query.trim())) {
    const created = await addMemory({
      query,
      effectiveQuery: result.rewrittenQuery?.trim() || query,
      intent: result.intent,
      timestamp: Date.now(),
    });
    memoryRecorded = true;
    console.info('[AISearch] 搜索已记入记忆:', { query, created });
  }

  return {
    ...result,
    contextQueries: candidates.map((record) => record.effectiveQuery.trim()),
    memoryRecorded,
  };
}
