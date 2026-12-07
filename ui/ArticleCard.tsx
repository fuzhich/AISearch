import type { DragEvent } from 'react';
import type { ArticleItem } from '../core/types';
import { onItemDragStart } from './drag';

export function ArticleCard({ item, id }: { item: ArticleItem; id?: string }) {
  return (
    <article
      id={id}
      className="card article-card"
      draggable
      onDragStart={(event: DragEvent<HTMLElement>) => onItemDragStart(event, item)}
      title="拖动卡片到右侧资料盒可收藏"
    >
      <h3>
        <a href={item.url} target="_blank" rel="noreferrer">
          {item.title}
        </a>
      </h3>
      {item.excerpt && <p className="excerpt">{item.excerpt}</p>}
      <p className="meta">{item.source}</p>
    </article>
  );
}
