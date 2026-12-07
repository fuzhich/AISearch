import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { browser } from 'wxt/browser';
import {
  addImageMemory,
  deleteImageMemory,
  getImageMemories,
  type ImageMemory,
} from '../shared/memory';
import { getMuncherPosition, saveMuncherPosition } from '../shared/storage';
import { readImageDrag } from './drag';
import './memory-muncher.css';

type MuncherState = 'idle' | 'ready' | 'eating' | 'satisfied';

const FACES: Record<MuncherState, string> = {
  idle: '🧠',
  ready: '😮',
  eating: '😋',
  satisfied: '😌',
};

const LABELS: Record<MuncherState, string> = {
  idle: '记忆',
  ready: '放开吃掉',
  eating: '咀嚼中…',
  satisfied: '已收进记忆',
};

interface Props {
  onSaved: () => void;
  onActivate: () => void;
}

function clampPosition(x: number, y: number) {
  return {
    x: Math.min(Math.max(x, 8), window.innerWidth - 76),
    y: Math.min(Math.max(y, 8), window.innerHeight - 96),
  };
}

export function MemoryMuncher({ onSaved, onActivate }: Props) {
  const [position, setPosition] = useState(() => clampPosition(window.innerWidth - 96, 200));
  const [state, setState] = useState<MuncherState>('idle');
  const [images, setImages] = useState<ImageMemory[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [toast, setToast] = useState('');
  const dragDepth = useRef(0);
  const pointerDrag = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    void getMuncherPosition().then((stored) => {
      if (stored) setPosition(clampPosition(stored.x, stored.y));
    });
    void getImageMemories().then(setImages);

    const listener = (
      changes: Record<string, { newValue?: unknown }>,
      areaName: string,
    ) => {
      if (areaName !== 'local') return;
      const change = changes['savedImages'];
      if (!change) return;
      setImages(Array.isArray(change.newValue) ? (change.newValue as ImageMemory[]) : []);
    };
    browser.storage.onChanged.addListener(listener);

    const pending = timers.current;
    return () => {
      browser.storage.onChanged.removeListener(listener);
      pending.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    pointerDrag.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: position.x,
      originY: position.y,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = pointerDrag.current;
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved) setPosition(clampPosition(drag.originX + dx, drag.originY + dy));
  }

  function handlePointerUp() {
    const drag = pointerDrag.current;
    pointerDrag.current = null;
    if (!drag) return;
    if (drag.moved) {
      void saveMuncherPosition(position);
    } else {
      onActivate();
    }
  }

  function handleDragEnter(event: DragEvent) {
    event.preventDefault();
    dragDepth.current += 1;
    if (state === 'idle') setState('ready');
  }

  function handleDragOver(event: DragEvent) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }

  function handleDragLeave() {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0 && state === 'ready') setState('idle');
  }

  async function handleDrop(event: DragEvent) {
    event.preventDefault();
    dragDepth.current = 0;
    const payload = readImageDrag(event);
    if (!payload) {
      setState('idle');
      return;
    }

    setState('eating');
    try {
      const { memory, created } = await addImageMemory(payload);
      setImages(await getImageMemories());
      setState('satisfied');
      setToast(created ? `已收进记忆「${memory.title}」` : '这张图片已在记忆里');
      onSaved();
    } catch {
      setState('idle');
      return;
    }

    timers.current.push(window.setTimeout(() => setState('idle'), 1200));
    timers.current.push(window.setTimeout(() => setToast(''), 2400));
  }

  async function removeImage(id: string) {
    await deleteImageMemory(id);
    setImages(await getImageMemories());
    onSaved();
  }

  return (
    <div className="muncher-wrap" style={{ left: position.x, top: position.y }}>
      <div
        className={`muncher ${state}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        title="拖动可移动位置；点击打开记忆面板；把图片拖进来收进记忆"
      >
        <span className="face">{FACES[state]}</span>
        {images.length > 0 && <span className="count">{images.length}</span>}
        <span className="label">{LABELS[state]}</span>
        {toast && <span className="muncher-toast">{toast}</span>}
      </div>

      {images.length > 0 && (
        <div
          className="muncher-stack"
          onClick={() => setExpanded((value) => !value)}
          title={expanded ? '收起记忆图片' : '点击展开记忆图片'}
        >
          {images.slice(0, 3).map((image, index) => (
            <img
              key={image.id}
              src={image.thumbnailUrl ?? image.imageUrl}
              alt={image.title}
              referrerPolicy="no-referrer"
              style={{ zIndex: 3 - index }}
            />
          ))}
          {images.length > 3 && <span className="stack-more">+{images.length - 3}</span>}
        </div>
      )}

      {expanded && images.length > 0 && (
        <div className="muncher-expanded">
          {images.map((image) => (
            <div key={image.id} className="muncher-expanded-item">
              <a href={image.pageUrl} target="_blank" rel="noreferrer" title={image.title}>
                <img
                  src={image.thumbnailUrl ?? image.imageUrl}
                  alt={image.title}
                  referrerPolicy="no-referrer"
                />
              </a>
              <button
                type="button"
                className="muncher-delete"
                title="从记忆中删除"
                onClick={() => void removeImage(image.id)}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
