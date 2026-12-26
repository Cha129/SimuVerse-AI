import type { NotebookGraph } from '../lib/notebook';

const ticks = [0, 0.25, 0.5, 0.75, 1];
const label = (title: string, unit?: string) => unit && !title.includes(`(${unit})`) ? `${title} (${unit})` : title;
const display = (v: number) => Number(v.toPrecision(4)).toString();

export function NotebookComparisonPlot({ graph }: { graph: NotebookGraph }) {
  const visible = (y: number | null): y is number => y !== null && (graph.yCap === undefined || Math.abs(y) <= graph.yCap);
  const values = graph.series.flatMap((s) => s.points).filter((p): p is [number, number] => visible(p[1]));
  if (!values.length) return null;
  const xs = values.map(([x]) => x), ys = values.map(([, y]) => y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const left = 72, top = 34, width = 480, height = 155;
  const normalized = (value: number, low: number, high: number) => low === high ? 0.5 : (value - low) / (high - low);
  return <figure className="glass-soft min-w-0 p-3">
    <figcaption className="text-sm font-medium text-ink">{graph.title}</figcaption>
    <svg viewBox="0 0 580 232" className="block w-full" role="img" aria-label={`${graph.title}, ${label(graph.xLabel, graph.xUnit)} horizontally and ${label(graph.yLabel, graph.yUnit)} vertically`}>
      <g className="fill-slate-300 text-[12px]" fontFamily="sans-serif">
        <text x={left} y={19}>{label(graph.yLabel, graph.yUnit)}</text>
        <text x={left + width / 2} y={226} textAnchor="middle">{label(graph.xLabel, graph.xUnit)}</text>
        {ticks.map((t) => {
          const x = left + t * width, y = top + (1 - t) * height;
          return <g key={t}>
            <path className="stroke-slate-700" d={`M${x} ${top}V${top + height} M${left} ${y}H${left + width}`} />
            {(minX !== maxX || t === 0.5) && <text x={x} y={top + height + 17} textAnchor="middle">{display(minX + (maxX - minX) * t)}</text>}
            {(minY !== maxY || t === 0.5) && <text x={left - 7} y={y + 4} textAnchor="end">{display(minY + (maxY - minY) * t)}</text>}
          </g>;
        })}
      </g>
      {graph.series.map((s, index) => {
        let first = true;
        const path = s.points.map(([x, y]) => {
          if (!visible(y)) { first = true; return ''; }
          const cmd = first ? 'M' : 'L'; first = false;
          return `${cmd}${left + width * normalized(x, minX, maxX)} ${top + height * (1 - normalized(y, minY, maxY))}`;
        }).join(' ');
        return <path key={`${s.name}-${index}`} d={path} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? '5 3' : undefined} vectorEffect="non-scaling-stroke" />;
      })}
    </svg>
    <ul className="flex flex-wrap gap-2 text-xs text-muted" aria-label="Plot legend">{graph.series.map((s, index) => <li key={`${s.name}-${index}`} className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block w-4 border-t-2" style={{ borderColor: s.color, borderTopStyle: s.dashed ? 'dashed' : 'solid' }} />{s.name}</li>)}</ul>
  </figure>;
}
