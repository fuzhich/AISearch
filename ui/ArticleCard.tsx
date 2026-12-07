import type { DragEvent, MouseEvent } from 'react';
import type { ArticleItem } from '../core/types';
import { onItemDragStart } from './drag';

export function ArticleCard({
  item,
  id,
  onOpen,
}: {
  item: ArticleItem;
  id?: string;
  onOpen?: () => void;
}) {
  return (
    <article
      id={id}
      className="card article-card"
      draggable
      onDragStart={(event: DragEvent<HTMLElement>) => onItemDragStart(event, item)}
      onClick={(event: MouseEvent<HTMLElement>) => {
        if (!onOpen) return;
        event.preventDefault();
        onOpen();
      }}
      title="点击在中间栏打开，拖动可加入对话"
    >
      <div className="article-main">
        <h3>
          <a href={item.url} target="_blank" rel="noreferrer">
            {item.title}
          </a>
        </h3>
        {item.excerpt && <p className="excerpt">{item.excerpt}</p>}
        <p className="meta">{item.source}</p>
      </div>
      {item.imageUrl && (
        <div className="article-thumb">
          <img
            src={item.imageUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            draggable={false}
          />
        </div>
      )}
    </article>
  );
}
