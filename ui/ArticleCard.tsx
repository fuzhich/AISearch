import type { DragEvent, MouseEvent } from 'react';
import type { ArticleItem } from '../core/types';
import { onItemDragStart } from './drag';

const ACCENTS = [
  '#2563eb',
  '#7c3aed',
  '#db2777',
  '#dc2626',
  '#ea580c',
  '#059669',
  '#0891b2',
  '#4f46e5',
];

function articleAccent(title: string): { background: string; char: string } {
  let hash = 0;
  for (const char of title) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  const color = ACCENTS[hash % ACCENTS.length]!;
  const second = ACCENTS[(hash + 3) % ACCENTS.length]!;
  const first = Array.from(title.trim())[0] ?? '文';
  return { background: `linear-gradient(135deg, ${color}, ${second})`, char: first.toUpperCase() };
}

export function ArticleCard({
  item,
  id,
  onOpen,
}: {
  item: ArticleItem;
  id?: string;
  onOpen?: () => void;
}) {
  const accent = articleAccent(item.title);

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
      <div
        className="article-thumb"
        style={{ background: item.imageUrl ? undefined : accent.background }}
      >
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            draggable={false}
          />
        ) : (
          <span className="article-thumb-char" aria-hidden>
            {accent.char}
          </span>
        )}
      </div>
    </article>
  );
}
