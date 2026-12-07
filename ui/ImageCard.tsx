import type { ImageItem } from '../core/types';
import { onImageDragStart } from './drag';

export function ImageCard({ item, id }: { item: ImageItem; id?: string }) {
  return (
    <a id={id} className="image-card" href={item.url} target="_blank" rel="noreferrer" title={item.title}>
      <img
        src={item.thumbnailUrl ?? item.imageUrl}
        alt={item.title}
        loading="lazy"
        referrerPolicy="no-referrer"
        draggable
        onDragStart={(event) =>
          onImageDragStart(event, {
            imageUrl: item.imageUrl,
            thumbnailUrl: item.thumbnailUrl,
            pageUrl: item.url,
            title: item.title,
            source: item.source,
          })
        }
      />
      <span className="image-title">{item.title}</span>
    </a>
  );
}
