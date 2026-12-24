import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { GraphSpec } from '../simulations/types';
import { cn } from '../lib/format';

type Row = Record<string, number | null>;

function mergeSeries(graph: GraphSpec): Row[] {
  const rows = new Map<number, Row>();
  for (const series of graph.series) {
    for (const pt of series.data) {
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
      if (graph.yCap !== undefined && Math.abs(pt.y) > graph.yCap) continue;
      let row = rows.get(pt.x);
      if (!row) {
        row = { x: pt.x };
        rows.set(pt.x, row);
      }
      row[series.name] = pt.y;
    }
  }
  return [...rows.values()].sort((a, b) => (a.x as number) - (b.x as number));
}

function tickFormat(value: number): string {
  const abs = Math.abs(value);
  if (abs === 0) return '0';
  if (abs >= 100000) return value.toExponential(1).replace('e+', 'e');
  if (abs >= 10000) return `${(value / 1000).toFixed(0)}k`;
  if (abs >= 100) return value.toFixed(0);
  if (abs >= 10) return value.toFixed(1).replace(/\.0$/, '');
  if (abs >= 1) return value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return value.toPrecision(2);
}

function tooltipFormat(value: number | string): string {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return String(value);
  const abs = Math.abs(n);
  if (abs !== 0 && (abs < 0.001 || abs >= 100000)) return n.toExponential(3);
  return n.toFixed(abs >= 100 ? 1 : 3).replace(/\.?0+$/, '') || '0';
}

function GraphCard({ graph, height, single }: { graph: GraphSpec; height: number; single: boolean }) {
  const data = useMemo(() => mergeSeries(graph), [graph]);
  const hasSeries = graph.series.length > 0 && data.length > 0;
  return (
    <figure className="glass-soft min-w-0 p-4">
      <figcaption className="mb-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="font-display text-sm font-semibold text-[color:rgb(var(--ui-ink))]">{graph.title}</h3>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {graph.series.map((s) => (
              <span key={s.name} className="inline-flex items-center gap-1.5 text-xs font-medium text-[color:rgb(var(--ui-muted))]">
                <span
                  className="inline-block h-[2px] w-4 rounded-full"
                  style={{
                    background: s.dashed ? `repeating-linear-gradient(90deg, ${s.color} 0 4px, transparent 4px 7px)` : s.color,
                  }}
                  aria-hidden="true"
                />
                {s.name}
              </span>
            ))}
          </div>
        </div>
        {graph.description ? <p className="mt-1.5 text-[13px] leading-relaxed text-[color:rgb(var(--ui-muted))]">{graph.description}</p> : null}
      </figcaption>
      {hasSeries ? (
        <div style={{ width: '100%', height }} role="img" aria-label={`${graph.title}. ${graph.description ?? ''} Series: ${graph.series.map((s) => s.name).join(', ')}.`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 10, bottom: 4, left: single ? -6 : -10 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.10)" strokeDasharray="3 5" vertical={false} />
              <XAxis
                dataKey="x"
                type="number"
                domain={['dataMin', 'dataMax']}
                tickCount={single ? 6 : 5}
                tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono Variable, monospace' }}
                tickLine={false}
                axisLine={{ stroke: 'rgba(148,163,184,0.25)' }}
                tickFormatter={tickFormat}
                height={24}
                allowDecimals
              />
              <YAxis
                tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono Variable, monospace' }}
                tickLine={false}
                axisLine={false}
                width={44}
                tickFormatter={tickFormat}
                domain={['auto', 'auto']}
              />
              <Tooltip
                cursor={{ stroke: 'rgba(34,211,238,0.35)', strokeWidth: 1, strokeDasharray: '3 4' }}
                contentStyle={{
                  background: '#0b1322',
                  border: '1px solid rgba(148,163,184,0.22)',
                  borderRadius: 10,
                  fontSize: 11,
                  fontFamily: 'JetBrains Mono Variable, monospace',
                  color: '#F8FAFC',
                  boxShadow: '0 16px 40px -16px rgba(0,0,0,0.9)',
                }}
                labelStyle={{ color: '#94A3B8', marginBottom: 3 }}
                labelFormatter={(value) => `${graph.xLabel}: ${tooltipFormat(value as number)}`}
                formatter={(value, name) => [tooltipFormat(value as number), String(name)]}
              />
              {graph.referenceX !== undefined && Number.isFinite(graph.referenceX) ? (
                <ReferenceLine
                  x={graph.referenceX}
                  stroke="rgba(245,158,11,0.65)"
                  strokeDasharray="4 4"
                  label={{ value: graph.referenceLabel ?? '', position: 'insideTopRight', fill: '#F59E0B', fontSize: 10 }}
                />
              ) : null}
              {graph.series.map((s) => (
                <Line
                  key={s.name}
                  type="monotone"
                  dataKey={s.name}
                  stroke={s.color}
                  strokeWidth={2}
                  strokeDasharray={s.dashed ? '5 4' : undefined}
                  dot={false}
                  activeDot={{ r: 3.5, strokeWidth: 0, fill: s.color }}
                  connectNulls={false}
                  isAnimationActive={false}
                  strokeLinecap="round"
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="flex h-32 items-center justify-center text-xs text-[color:rgb(var(--ui-muted))]">No plottable data in the current view.</div>
      )}
      <div className="mt-1 flex justify-between px-1 text-xs text-[color:rgb(var(--ui-muted)/0.88)]">
        <span>{graph.xLabel}</span>
        <span>{graph.yLabel}</span>
      </div>
    </figure>
  );
}

export function ResultCharts({ graphs, compact = false, className }: { graphs: GraphSpec[]; compact?: boolean; className?: string }) {
  if (graphs.length === 0) return null;
  const twoColumns = graphs.length > 1 && !compact;
  return (
    <div className={cn('grid grid-cols-1 gap-4', twoColumns && 'lg:grid-cols-2', className)}>
      {graphs.map((graph) => (
        <GraphCard key={graph.id} graph={graph} height={compact ? 170 : twoColumns ? 220 : 250} single={compact || !twoColumns} />
      ))}
    </div>
  );
}
