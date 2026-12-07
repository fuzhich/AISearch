import type { DragEvent } from 'react';
import type { DataItem } from '../core/types';
import { Chart } from './Chart';
import { onItemDragStart } from './drag';

export function DataCard({ item, id }: { item: DataItem; id?: string }) {
  const isTable = item.data.kind === 'table';

  return (
    <article
      id={id}
      className={`card data-card ${isTable ? 'table-card' : ''}`}
      draggable
      onDragStart={(event: DragEvent<HTMLElement>) => onItemDragStart(event, item)}
      onClick={() => {
        if (item.url) window.open(item.url, '_blank', 'noopener');
      }}
      title={item.url ? '点击打开数据来源，拖动可加入对话' : '拖动可加入对话'}
    >
      <h3>
        {item.url ? (
          <a href={item.url} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
            {item.title}
          </a>
        ) : (
          item.title
        )}
      </h3>

      {item.data.kind === 'table' ? (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                {item.data.columns.map((column, index) => (
                  <th key={index}>{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {item.data.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Chart
          type={item.data.chartType}
          labels={item.data.labels}
          series={item.data.series}
          unit={item.data.unit}
        />
      )}

      {item.summary && <p className="data-summary">{item.summary}</p>}
      <p className="meta">{item.source}</p>
    </article>
  );
}
