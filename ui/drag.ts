import type { DragEvent } from 'react';
import type { ContentItem, ImageItem } from '../core/types';

export const ITEM_DRAG_TYPE = 'application/x-aisearch-item';

export function onItemDragStart(event: DragEvent<HTMLElement>, item: ContentItem) {
  event.dataTransfer.effectAllowed = 'copy';
  event.dataTransfer.setData(ITEM_DRAG_TYPE, JSON.stringify(item));
  if (item.url.startsWith('http')) {
    event.dataTransfer.setData('text/uri-list', item.url);
  }
}

export function readDroppedItem(event: DragEvent): ContentItem | null {
  const raw = event.dataTransfer.getData(ITEM_DRAG_TYPE);
  if (raw) {
    try {
      return JSON.parse(raw) as ContentItem;
    } catch {
      // fall through to uri-list
    }
  }

  const uri = event.dataTransfer.getData('text/uri-list') || event.dataTransfer.getData('text/plain');
  if (uri && /^(https?:|data:image\/)/.test(uri)) {
    const image: ImageItem = {
      intent: 'image',
      id: uri,
      title: '拖入的图片',
      url: uri,
      source: '拖放',
      imageUrl: uri,
    };
    return image;
  }
  return null;
}
