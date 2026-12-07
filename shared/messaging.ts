import { browser } from 'wxt/browser';
import type { ContentItem, Intent, IntentResult, SearchResult } from '../core/types';

export type ExtensionMessage =
  | {
      type: 'agent';
      query: string;
      sessionId?: string;
      history?: { query: string; answer: string }[];
    }
  | { type: 'classify'; query: string; sessionId?: string }
  | { type: 'search'; query: string; effectiveQuery: string; intent: Intent }
  | {
      type: 'answer';
      query: string;
      intent: Intent;
      items: ContentItem[];
      history?: { query: string; answer: string }[];
      sessionId?: string;
      usedMaterialIds?: number[];
    }
  | { type: 'summarize-memory' }
  | { type: 'reflect-memory'; query: string; intent: Intent; sessionId?: string };

export type MessageResponse<T> = { ok: true; data: T } | { ok: false; error: string };

export type ClassifyResponse = MessageResponse<IntentResult>;
export type SearchResponse = MessageResponse<SearchResult>;

export async function sendMessage<T>(message: ExtensionMessage): Promise<MessageResponse<T>> {
  const response = await browser.runtime.sendMessage(message);
  return response as MessageResponse<T>;
}
