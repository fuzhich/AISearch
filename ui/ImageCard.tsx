import type { ImageItem } from '../core/types';

export function ImageCard({ item }: { item: ImageItem }) {
  return (
    <a className="image-card" href={item.url} target="_blank" rel="noreferrer" title={item.title}>
      <img src={item.thumbnailUrl ?? item.imageUrl} alt={item.title} loading="lazy" referrerPolicy="no-referrer" />
      <span className="image-title">{item.title}</span>
    </a>
  );
}
