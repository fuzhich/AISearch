import type { DragEvent } from 'react';
import type { SiteItem, DownloadItem } from '../core/types';
import { onItemDragStart } from './drag';

export function LinkCard({ item, id }: { item: SiteItem | DownloadItem; id?: string }) {
  const badge = item.intent === 'site' ? '直达' : '下载';
  return (
    <article
      id={id}
      className="card link-card"
      draggable
      onDragStart={(event: DragEvent<HTMLElement>) => onItemDragStart(event, item)}
      title="拖动卡片到右侧资料盒可收藏"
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
