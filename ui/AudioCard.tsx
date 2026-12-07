import { useState, type DragEvent, type MouseEvent } from 'react';
import type { AudioItem } from '../core/types';
import { onItemDragStart } from './drag';

export function AudioCard({
  item,
  id,
  onOpen,
}: {
  item: AudioItem;
  id?: string;
  onOpen?: () => void;
}) {
  const [playing, setPlaying] = useState(false);

  return (
    <article
      id={id}
      className="card audio-card"
      draggable
      onDragStart={(event: DragEvent<HTMLElement>) => onItemDragStart(event, item)}
      onClick={(event: MouseEvent<HTMLElement>) => {
        if (!onOpen) return;
        event.preventDefault();
        onOpen();
      }}
      title="点击在中间栏打开，拖动可加入对话"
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
