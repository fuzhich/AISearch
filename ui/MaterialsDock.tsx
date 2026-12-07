import { useEffect, useRef, useState, type DragEvent } from 'react';
import { browser } from 'wxt/browser';
import { INTENT_LABELS } from '../core/types';
import {
  addMaterial,
  deleteMaterial,
  getMaterials,
  type StoredMaterial,
} from '../shared/memory';
import { readDroppedItem } from './drag';
import './materials-dock.css';

export function MaterialsDock() {
  const [materials, setMaterials] = useState<StoredMaterial[]>([]);
  const [dragging, setDragging] = useState(false);
  const [toast, setToast] = useState('');
  const depth = useRef(0);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    void getMaterials().then(setMaterials);

    const listener = (
      changes: Record<string, { newValue?: unknown }>,
      areaName: string,
    ) => {
      if (areaName !== 'local') return;
      const change = changes['materials'];
      if (!change) return;
      setMaterials(Array.isArray(change.newValue) ? (change.newValue as StoredMaterial[]) : []);
    };
    browser.storage.onChanged.addListener(listener);

    const pending = timers.current;
    return () => {
      browser.storage.onChanged.removeListener(listener);
      pending.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  function handleDragEnter(event: DragEvent) {
    event.preventDefault();
    depth.current += 1;
    setDragging(true);
  }

  function handleDragOver(event: DragEvent) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }

  function handleDragLeave() {
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setDragging(false);
  }

  async function handleDrop(event: DragEvent) {
    event.preventDefault();
    depth.current = 0;
    setDragging(false);

    const item = readDroppedItem(event);
    if (!item) return;

    const { material, created } = await addMaterial(item);
    setMaterials(await getMaterials());
    setToast(created ? `已存入资料「${material.item.title}」` : '这条资料已在盒子里');
    timers.current.push(window.setTimeout(() => setToast(''), 2200));
  }

  async function remove(id: string) {
    await deleteMaterial(id);
    setMaterials(await getMaterials());
  }

  return (
    <aside
      className={`materials-dock ${dragging ? 'dragging' : ''}`}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="dock-head">
        资料盒
        <span className="dock-count">{materials.length}</span>
      </div>

      <div className="dock-list">
        {materials.length === 0 && (
          <div className="dock-empty">把搜索卡片拖动到这里，当作资料收进记忆</div>
        )}

        {materials.map((material) => (
          <DockItem key={material.id} material={material} onDelete={remove} />
        ))}
      </div>

      {toast && <div className="dock-toast">{toast}</div>}
    </aside>
  );
}

function DockItem({
  material,
  onDelete,
}: {
  material: StoredMaterial;
  onDelete: (id: string) => Promise<void>;
}) {
  const { item } = material;
  const thumbnail =
    item.intent === 'image'
      ? (item.thumbnailUrl ?? item.imageUrl)
      : item.intent === 'video'
        ? item.coverUrl
        : undefined;

  return (
    <div className="dock-item">
      <a href={item.url} target="_blank" rel="noreferrer" title={item.title}>
        {thumbnail ? (
          <img src={thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <span className="dock-badge">{INTENT_LABELS[item.intent]}</span>
        )}
        <span className="dock-title">{item.title}</span>
      </a>
      <button
        type="button"
        className="dock-delete"
        title="删除这条资料"
        onClick={() => void onDelete(material.id)}
      >
        ✕
      </button>
    </div>
  );
}
