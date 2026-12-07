import type { ChartSeries, ChartType } from '../core/types';
import { formatCompact } from '../core/search/format';

const COLORS = ['#2563eb', '#f97316', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4'];

type PreparedSeries = ChartSeries & { color: string };

const WIDTH = 340;
const HEIGHT = 180;
const PADDING = { top: 12, right: 10, bottom: 26, left: 44 };
const INNER_W = WIDTH - PADDING.left - PADDING.right;
const INNER_H = HEIGHT - PADDING.top - PADDING.bottom;

interface ChartProps {
  type: ChartType;
  labels: string[];
  series: ChartSeries[];
  unit?: string;
}

export function Chart({ type, labels, series, unit }: ChartProps) {
  if (labels.length === 0 || series.length === 0) {
    return <div className="chart-empty">暂无数据</div>;
  }

  const prepared: PreparedSeries[] = series.map((item, index) => ({
    ...item,
    color: item.color ?? COLORS[index % COLORS.length]!,
    values: item.values.slice(0, labels.length),
  }));

  if (type === 'pie') return <PieChart labels={labels} series={prepared} />;
  return <AxisChart type={type} labels={labels} series={prepared} unit={unit} />;
}

function AxisChart({
  type,
  labels,
  series,
  unit,
}: {
  type: Exclude<ChartType, 'pie'>;
  labels: string[];
  series: PreparedSeries[];
  unit?: string;
}) {
  const finite = series.flatMap((item) => item.values.filter((value) => Number.isFinite(value)));
  if (finite.length === 0) return <div className="chart-empty">暂无数据</div>;

  const dataMin = Math.min(...finite);
  const dataMax = Math.max(...finite);
  let min = type === 'line' ? dataMin : Math.min(0, dataMin);
  let max = Math.max(dataMax, min + 1);
  const span = max - min;
  if (type === 'line') {
    min -= span * 0.08;
    max += span * 0.08;
  } else {
    max += span * 0.08;
  }

  const yOf = (value: number) => PADDING.top + INNER_H - ((value - min) / (max - min)) * INNER_H;
  const xCenter = (index: number) => PADDING.left + ((index + 0.5) / labels.length) * INNER_W;
  const xLine = (index: number) =>
    labels.length === 1
      ? PADDING.left + INNER_W / 2
      : PADDING.left + (index / (labels.length - 1)) * INNER_W;

  const ticks = [min, min + (max - min) / 2, max];
  const baseline = yOf(Math.max(min, 0));
  const labelStep = Math.max(1, Math.ceil(labels.length / 6));
  const labelIndices = labels
    .map((_, index) => index)
    .filter((index) => index % labelStep === 0 || index === labels.length - 1);

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="数据图表">
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={PADDING.left}
              x2={WIDTH - PADDING.right}
              y1={yOf(tick)}
              y2={yOf(tick)}
              stroke="#eef2f7"
            />
            <text x={PADDING.left - 6} y={yOf(tick) + 3} textAnchor="end" fontSize="9" fill="#94a3b8">
              {formatCompact(tick)}
            </text>
          </g>
        ))}

        {labelIndices.map((index) => (
          <text
            key={index}
            x={type === 'bar' ? xCenter(index) : xLine(index)}
            y={HEIGHT - 8}
            textAnchor="middle"
            fontSize="9"
            fill="#94a3b8"
          >
            {labels[index]}
          </text>
        ))}

        {type === 'bar' &&
          series.map((item, seriesIndex) => {
            const bandWidth = INNER_W / labels.length;
            const barWidth = Math.max(2, (bandWidth * 0.72) / series.length);
            return item.values.map((value, index) =>
              Number.isFinite(value) ? (
                <rect
                  key={`${seriesIndex}-${index}`}
                  x={PADDING.left + bandWidth * index + bandWidth * 0.14 + barWidth * seriesIndex}
                  y={Math.min(yOf(value), baseline)}
                  width={Math.max(1.5, barWidth - 1)}
                  height={Math.max(1, Math.abs(baseline - yOf(value)))}
                  fill={item.color}
                  rx={1.5}
                />
              ) : null,
            );
          })}

        {(type === 'line' || type === 'area') &&
          series.map((item, seriesIndex) => {
            const points = item.values
              .map((value, index) =>
                Number.isFinite(value) ? { x: xLine(index), y: yOf(value) } : null,
              )
              .filter((point): point is { x: number; y: number } => point !== null);
            if (points.length === 0) return null;
            const line = points.map((point) => `${point.x},${point.y}`).join(' ');
            return (
              <g key={seriesIndex}>
                {type === 'area' && (
                  <polygon
                    points={`${points[0]!.x},${baseline} ${line} ${points[points.length - 1]!.x},${baseline}`}
                    fill={item.color}
                    opacity={0.16}
                  />
                )}
                <polyline
                  points={line}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {points.length <= 14 &&
                  points.map((point, index) => (
                    <circle key={index} cx={point.x} cy={point.y} r={2.4} fill={item.color} />
                  ))}
              </g>
            );
          })}
      </svg>

      {series.length > 1 && (
        <div className="chart-legend">
          {series.map((item) => (
            <span key={item.name}>
              <i style={{ background: item.color }} />
              {item.name}
            </span>
          ))}
        </div>
      )}
      {unit && <div className="chart-unit">单位：{unit}</div>}
    </div>
  );
}

function PieChart({ labels, series }: { labels: string[]; series: PreparedSeries[] }) {
  const values = series[0]?.values ?? [];
  const slices = labels
    .map((label, index) => ({
      label,
      value: values[index],
      color: COLORS[index % COLORS.length]!,
    }))
    .filter(
      (slice): slice is { label: string; value: number; color: string } =>
        typeof slice.value === 'number' && slice.value > 0,
    )
    .slice(0, 6);

  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  if (total <= 0) return <div className="chart-empty">暂无数据</div>;

  const cx = 82;
  const cy = 90;
  const radius = 62;
  let angle = -Math.PI / 2;

  const arcs = slices.map((slice) => {
    const sweep = (slice.value / total) * Math.PI * 2;
    const start = angle;
    const end = angle + sweep;
    angle = end;
    const x1 = cx + radius * Math.cos(start);
    const y1 = cy + radius * Math.sin(start);
    const x2 = cx + radius * Math.cos(end);
    const y2 = cy + radius * Math.sin(end);
    const large = sweep > Math.PI ? 1 : 0;
    return {
      ...slice,
      d:
        sweep >= Math.PI * 2 - 0.0001
          ? null
          : `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`,
    };
  });

  return (
    <div className="chart-wrap chart-pie">
      <svg viewBox="0 0 320 180" role="img" aria-label="饼图">
        {arcs.length === 1 ? (
          <circle cx={cx} cy={cy} r={radius} fill={arcs[0]!.color} />
        ) : (
          arcs.map((slice) => <path key={slice.label} d={slice.d!} fill={slice.color} />)
        )}
      </svg>
      <div className="chart-legend column">
        {arcs.map((slice) => (
          <span key={slice.label}>
            <i style={{ background: slice.color }} />
            {slice.label} {Math.round((slice.value / total) * 100)}%
          </span>
        ))}
      </div>
    </div>
  );
}
