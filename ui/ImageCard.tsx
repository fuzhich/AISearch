import type { DragEvent } from 'react';
import type { ImageItem } from '../core/types';
import { onItemDragStart } from './drag';

export function ImageCard({ item, id }: { item: ImageItem; id?: string }) {
  return (
    <a
      id={id}
      className="image-card"
      href={item.url}
      target="_blank"
      rel="noreferrer"
      title={item.title}
      draggable
      onDragStart={(event: DragEvent<HTMLElement>) => onItemDragStart(event, item)}
    >
      <img
        src={item.thumbnailUrl ?? item.imageUrl}
        alt={item.title}
        loading="lazy"
        referrerPolicy="no-referrer"
        draggable={false}
      />
      <span className="image-title">{item.title}</span>
    </a>
  );
}
