import { defineBackground } from 'wxt/utils/define-background';
import type { MessageResponse, ExtensionMessage } from '../shared/messaging';
import { getSettings } from '../shared/storage';
import { addMemory, getMemory } from '../shared/memory';
import { selectContextQueries } from '../core/intent/context';
import { classifyQuery } from '../core/intent/classifier';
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
      const settings = await getSettings();
      const history = settings.memoryEnabled
        ? selectContextQueries(await getMemory(), settings.contextWindow)
        : [];
      const result = await classifyQuery(message.query, settings, history);
      return { ok: true, data: { ...result, contextQueries: history } };
    }
    case 'search': {
      const settings = await getSettings();
      const data = await searchByIntent(message.effectiveQuery, message.intent);
      if (settings.memoryEnabled && !/^demo$/i.test(message.query.trim())) {
        await addMemory({
          query: message.query,
          effectiveQuery: message.effectiveQuery,
          intent: message.intent,
          timestamp: Date.now(),
        });
      }
      return { ok: true, data };
    }
    default:
      return { ok: false, error: `未知消息类型: ${JSON.stringify(message)}` };
  }
}
