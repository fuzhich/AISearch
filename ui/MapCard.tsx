import type { DragEvent, MouseEvent } from 'react';
import type { MapItem } from '../core/types';
import { onItemDragStart } from './drag';

export function MapCard({
  item,
  id,
  onOpen,
}: {
  item: MapItem;
  id?: string;
  onOpen?: () => void;
}) {
  return (
    <article
      id={id}
      className="card map-card"
      draggable
      onDragStart={(event: DragEvent<HTMLElement>) => onItemDragStart(event, item)}
      onClick={(event: MouseEvent<HTMLElement>) => {
        if (!onOpen) return;
        event.preventDefault();
        onOpen();
      }}
      title="点击在中间栏查看地图，拖动可加入对话"
    >
      <div className="map-frame">
        <img
          src={item.mapImageUrl}
          alt={`${item.title} 地图`}
          loading="lazy"
          referrerPolicy="no-referrer"
          draggable={false}
        />
      </div>
      <div className="card-body">
        <h3>
          <a href={item.url} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
            {item.title}
          </a>
        </h3>
        <p className="meta">{[item.address, item.source].filter(Boolean).join(' · ')}</p>
      </div>
    </article>
  );
}
