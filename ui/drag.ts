import type { DragEvent } from 'react';

export const IMAGE_DRAG_TYPE = 'application/x-aisearch-image';

export interface ImageDragPayload {
  imageUrl: string;
  thumbnailUrl?: string;
  pageUrl: string;
  title: string;
  source: string;
}

export function onImageDragStart(event: DragEvent<HTMLImageElement>, payload: ImageDragPayload) {
  event.dataTransfer.effectAllowed = 'copy';
  event.dataTransfer.setData(IMAGE_DRAG_TYPE, JSON.stringify(payload));
  if (payload.imageUrl.startsWith('http')) {
    event.dataTransfer.setData('text/uri-list', payload.imageUrl);
  }
}

export function readImageDrag(event: DragEvent): ImageDragPayload | null {
  const raw = event.dataTransfer.getData(IMAGE_DRAG_TYPE);
  if (raw) {
    try {
      return JSON.parse(raw) as ImageDragPayload;
    } catch {
      // fall through to uri-list
    }
  }

  const uri = event.dataTransfer.getData('text/uri-list') || event.dataTransfer.getData('text/plain');
  if (uri && /^(https?:|data:image\/)/.test(uri)) {
    return { imageUrl: uri, pageUrl: uri, title: '拖入的图片', source: '拖放' };
  }
  return null;
}
