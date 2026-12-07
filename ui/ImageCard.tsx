import type { DragEvent, MouseEvent } from 'react';
import type { ImageItem } from '../core/types';
import { onItemDragStart } from './drag';

export function ImageCard({
  item,
  id,
  onOpen,
}: {
  item: ImageItem;
  id?: string;
  onOpen?: () => void;
}) {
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
      onClick={(event: MouseEvent<HTMLElement>) => {
        if (!onOpen) return;
        event.preventDefault();
        onOpen();
      }}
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
