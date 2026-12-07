import { useState } from 'react';
import type { VideoItem } from '../core/types';
import { onImageDragStart } from './drag';

export function VideoCard({ item, id }: { item: VideoItem; id?: string }) {
  const [playing, setPlaying] = useState(false);

  return (
    <article id={id} className="card video-card">
      <div className="video-frame">
        {playing && item.embedUrl ? (
          <iframe src={item.embedUrl} title={item.title} allowFullScreen allow="autoplay; fullscreen" />
        ) : (
          <button
            type="button"
            className="video-cover"
            onClick={() => item.embedUrl && setPlaying(true)}
            disabled={!item.embedUrl}
            aria-label={item.embedUrl ? '播放视频' : '该视频不支持嵌入播放'}
          >
            {item.coverUrl ? (
              <img
                src={item.coverUrl}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                draggable
                onDragStart={(event) =>
                  onImageDragStart(event, {
                    imageUrl: item.coverUrl ?? item.url,
                    thumbnailUrl: item.coverUrl,
                    pageUrl: item.url,
                    title: item.title,
                    source: item.source,
                  })
                }
              />
            ) : (
              <span className="cover-fallback">无封面</span>
            )}
            {item.embedUrl && <span className="play-badge">▶</span>}
            {item.duration && <span className="duration-badge">{item.duration}</span>}
          </button>
        )}
      </div>
      <div className="card-body">
        <h3>
          <a href={item.url} target="_blank" rel="noreferrer">
            {item.title}
          </a>
        </h3>
        <p className="meta">
          {[item.author, item.viewCount !== undefined ? `${formatCount(item.viewCount)} 播放` : undefined, item.source]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
    </article>
  );
}

function formatCount(count: number): string {
  if (count >= 10000) return `${(count / 10000).toFixed(1)} 万`;
  return String(count);
}
