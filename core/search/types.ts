import type { ContentItem, Intent } from '../types';

export interface SearchBackend {
  id: string;
  label: string;
  supportedIntents: Intent[];
  /** 返回 false 时该后端不参与本次检索 */
  test?: (query: string) => boolean;
  search(query: string, intent: Intent): Promise<ContentItem[]>;
}
