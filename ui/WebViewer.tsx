import type { ContentItem } from '../core/types';

interface Props {
  item: ContentItem;
  onBack: () => void;
}

export function WebViewer({ item, onBack }: Props) {
  const frameUrl = item.intent === 'video' && item.embedUrl ? item.embedUrl : item.url;
  const showsFrame =
    item.intent !== 'audio' &&
    item.intent !== 'map' &&
    !(item.intent === 'video' && item.videoUrl);

  return (
    <div className="web-viewer">
      <div className="web-viewer-head">
        <button type="button" className="web-back" onClick={onBack}>
          ← 返回
        </button>
        <span className="web-title" title={item.title}>
          {item.title}
        </span>
        <a className="web-open" href={item.url} target="_blank" rel="noreferrer">
          新标签打开
        </a>
      </div>
      {showsFrame && (
        <div className="web-hint">部分网站禁止内嵌显示；若页面空白，请点右上角「新标签打开」</div>
      )}
      <div className="web-body">
        {item.intent === 'audio' ? (
          <div className="web-audio">
            {item.coverUrl && (
              <img src={item.coverUrl} alt="" referrerPolicy="no-referrer" />
            )}
            <audio src={item.audioUrl} controls autoPlay />
            <p className="web-audio-meta">
              {[item.artist, item.source].filter(Boolean).join(' · ')}
            </p>
          </div>
        ) : item.intent === 'map' ? (
          <div className="web-map">
            <img src={item.mapImageUrl} alt={`${item.title} 地图`} referrerPolicy="no-referrer" />
            {item.address && <p className="web-map-meta">{item.address}</p>}
            <a className="web-map-link" href={item.url} target="_blank" rel="noreferrer">
              在高德地图中打开
            </a>
          </div>
        ) : item.intent === 'video' && item.videoUrl ? (
          <video src={item.videoUrl} controls autoPlay playsInline />
        ) : (
          <iframe src={frameUrl} title={item.title} allow="fullscreen" />
        )}
      </div>
    </div>
  );
}
