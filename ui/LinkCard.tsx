import type { DragEvent, MouseEvent } from 'react';
import type { SiteItem, DownloadItem } from '../core/types';
import { onItemDragStart } from './drag';

export function LinkCard({
  item,
  id,
  onOpen,
}: {
  item: SiteItem | DownloadItem;
  id?: string;
  onOpen?: () => void;
}) {
  const badge = item.intent === 'site' ? '直达' : '下载';
  return (
    <article
      id={id}
      className="card link-card"
      draggable
      onDragStart={(event: DragEvent<HTMLElement>) => onItemDragStart(event, item)}
      onClick={(event: MouseEvent<HTMLElement>) => {
        if (!onOpen) return;
        event.preventDefault();
        onOpen();
      }}
      title="点击在中间栏打开，拖动可收藏到资料库"
    >
      <h3>
        <a href={item.url} target="_blank" rel="noreferrer">
          {item.title}
        </a>
      </h3>
      <p className="meta">
        {item.intent === 'site' ? item.domain : item.url} · {item.source}
      </p>
      <span className={`link-badge ${item.intent}`}>{badge}</span>
    </article>
  );
}
