import type { ContentItem } from '../core/types';

interface Props {
  item: ContentItem;
  onBack: () => void;
}

export function WebViewer({ item, onBack }: Props) {
  const frameUrl = item.intent === 'video' && item.embedUrl ? item.embedUrl : item.url;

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
      <div className="web-hint">部分网站禁止内嵌显示；若页面空白，请点右上角「新标签打开」</div>
      <div className="web-body">
        {item.intent === 'video' && item.videoUrl ? (
          <video src={item.videoUrl} controls autoPlay playsInline />
        ) : (
          <iframe src={frameUrl} title={item.title} allow="fullscreen" />
        )}
      </div>
    </div>
  );
}
