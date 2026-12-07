import { defineBackground } from 'wxt/utils/define-background';
import type { MessageResponse, ExtensionMessage } from '../shared/messaging';
import { getSettings } from '../shared/storage';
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
      return { ok: true, data: await classifyQuery(message.query, settings) };
    }
    case 'search':
      return { ok: true, data: await searchByIntent(message.query, message.intent) };
    default:
      return { ok: false, error: `未知消息类型: ${JSON.stringify(message)}` };
  }
}
