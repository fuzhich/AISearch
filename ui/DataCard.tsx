import type { DragEvent } from 'react';
import type { DataItem } from '../core/types';
import { Chart } from './Chart';
import { onItemDragStart } from './drag';

export function DataCard({ item, id }: { item: DataItem; id?: string }) {
  return (
    <article
      id={id}
      className="card data-card"
      draggable
      onDragStart={(event: DragEvent<HTMLElement>) => onItemDragStart(event, item)}
      onClick={() => window.open(item.url, '_blank', 'noopener')}
      title="点击打开数据来源，拖动可加入对话"
    >
      <h3>
        <a href={item.url} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
          {item.title}
        </a>
      </h3>
      <Chart type={item.chartType} labels={item.labels} series={item.series} unit={item.unit} />
      {item.summary && <p className="data-summary">{item.summary}</p>}
      <p className="meta">{item.source}</p>
    </article>
  );
}
