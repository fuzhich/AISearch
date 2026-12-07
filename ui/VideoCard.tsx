import { useState, type DragEvent } from 'react';
import type { VideoItem } from '../core/types';
import { onItemDragStart } from './drag';

export function VideoCard({ item, id }: { item: VideoItem; id?: string }) {
  const [playing, setPlaying] = useState(false);

  return (
    <article
      id={id}
      className="card video-card"
      draggable
      onDragStart={(event: DragEvent<HTMLElement>) => onItemDragStart(event, item)}
      title="拖动卡片到右侧资料盒可收藏"
    >
      <div className="video-frame">
        {playing && item.videoUrl ? (
          <video src={item.videoUrl} controls autoPlay playsInline />
        ) : playing && item.embedUrl ? (
          <iframe
            src={item.embedUrl}
            title={item.title}
            allow="autoplay; fullscreen; picture-in-picture"
          />
        ) : (
          <button
            type="button"
            className="video-cover"
            onClick={() => (item.videoUrl || item.embedUrl) && setPlaying(true)}
            disabled={!item.videoUrl && !item.embedUrl}
            aria-label={item.videoUrl || item.embedUrl ? '播放视频' : '该视频不支持页内播放'}
          >
            {item.coverUrl ? (
              <img
                src={item.coverUrl}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                draggable={false}
              />
            ) : (
              <span className="cover-fallback">无封面</span>
            )}
            {(item.videoUrl || item.embedUrl) && <span className="play-badge">▶</span>}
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
