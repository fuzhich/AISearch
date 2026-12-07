import { INTENTS, INTENT_LABELS, type ContentItem, type Intent } from '../types';

export interface Section {
  intent: Intent;
  title: string;
  items: ContentItem[];
}

/** 主意图分组在前，其余意图按固定顺序追加；空分组不输出 */
export function buildSections(primary: Intent, items: ContentItem[]): Section[] {
  const grouped = new Map<Intent, ContentItem[]>();
  for (const item of items) {
    const list = grouped.get(item.intent) ?? [];
    list.push(item);
    grouped.set(item.intent, list);
  }

  const order = [primary, ...INTENTS.filter((intent) => intent !== primary)];
  return order
    .filter((intent) => grouped.has(intent))
    .map((intent) => ({
      intent,
      title: INTENT_LABELS[intent],
      items: grouped.get(intent)!,
    }));
}
