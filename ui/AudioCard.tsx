import { useState, type DragEvent, type MouseEvent } from 'react';
import type { AudioItem } from '../core/types';
import { onItemDragStart } from './drag';

export function AudioCard({
  item,
  id,
}: {
  item: AudioItem;
  id?: string;
}) {
  const [playing, setPlaying] = useState(false);

  return (
    <article
      id={id}
      className="card audio-card"
      draggable
      onDragStart={(event: DragEvent<HTMLElement>) => onItemDragStart(event, item)}
      onClick={(event: MouseEvent<HTMLElement>) => {
        event.preventDefault();
        if (item.audioUrl) setPlaying(true);
        else window.open(item.url, '_blank', 'noopener');
      }}
      title={item.audioUrl ? '点击播放，标题链接可打开原页；拖动可加入对话' : '点击打开原页；拖动可加入对话'}
    >
      <div className="audio-cover">
        {item.coverUrl ? (
          <img
            src={item.coverUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            draggable={false}
          />
        ) : (
          <span className="cover-fallback">♪</span>
        )}
        <button
          type="button"
          className="play-badge audio-play"
          aria-label={playing ? '收起播放器' : '页内播放'}
          onClick={(event) => {
            event.stopPropagation();
            setPlaying((value) => !value);
          }}
        >
          {playing ? '❚❚' : '▶'}
        </button>
      </div>
      <div className="card-body">
        <h3>
          <a href={item.url} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
            {item.title}
          </a>
        </h3>
        <p className="meta">
          {[item.artist, item.duration, item.source].filter(Boolean).join(' · ')}
        </p>
        {playing && (
          <audio
            src={item.audioUrl}
            controls
            autoPlay
            onClick={(event) => event.stopPropagation()}
            onEnded={() => setPlaying(false)}
          />
        )}
      </div>
    </article>
  );
}
