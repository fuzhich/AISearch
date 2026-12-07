import type { ArticleItem } from '../core/types';

export function ArticleCard({ item, id }: { item: ArticleItem; id?: string }) {
  return (
    <article id={id} className="card article-card">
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
