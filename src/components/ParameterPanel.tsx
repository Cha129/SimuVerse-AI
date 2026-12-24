import { useEffect, useId, useRef, useState } from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { ParamSpec, ParamValue, ParameterValues } from '../simulations/types';
import type { RegisteredSimulation } from '../simulations/registry';
import { coerceControlValue, formatParamValue, paramsEqual } from '../lib/validation';
import { cn } from '../lib/format';

interface NumberBoxProps {
  spec: ParamSpec;
  value: number;
  onCommit: (value: number) => void;
  label: string;
  compactInput?: boolean;
}

function NumberBox({ spec, value, onCommit, label, compactInput = false }: NumberBoxProps) {
  const [draft, setDraft] = useState(() => formatParamValue(spec, value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) setDraft(formatParamValue(spec, value));
  }, [value, spec]);

  const handleChange = (raw: string) => {
    setDraft(raw);
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.') return;
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return;
    const inRange = (spec.min === undefined || num >= spec.min) && (spec.max === undefined || num <= spec.max);
    if (inRange) onCommit(spec.integer ? Math.round(num) : num);
  };

  const handleBlur = () => {
    focusedRef.current = false;
    const parsed = coerceControlValue(spec, draft);
    if (parsed !== null && typeof parsed === 'number') {
      onCommit(parsed);
      setDraft(formatParamValue(spec, parsed));
    } else {
      setDraft(formatParamValue(spec, value));
    }
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label}
      value={draft}
      onFocus={(e) => {
        focusedRef.current = true;
        e.currentTarget.select();
      }}
      onChange={(e) => handleChange(e.target.value)}
      onBlur={handleBlur}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setDraft(formatParamValue(spec, value));
          focusedRef.current = false;
          e.currentTarget.blur();
        }
      }}
      className={cn(
        'rounded-lg border border-[color:rgb(var(--ui-line)/0.9)] bg-[color:rgb(var(--ui-panel))] text-right font-mono text-[color:rgb(var(--ui-ink))] transition-colors focus:border-[color:rgb(var(--ui-accent)/0.6)] focus:outline-none focus:ring-2 focus:ring-[color:rgb(var(--ui-accent)/0.2)]',
        compactInput ? 'h-9 w-full px-2 text-xs' : 'h-8 w-[66px] px-2 text-xs',
      )}
    />
  );
}

function MatrixField({ meta, params, onChange, compact }: { meta: RegisteredSimulation; params: ParameterValues; onChange: (p: ParameterValues) => void; compact: boolean }) {
  const specs = meta.parameters.filter((p) => ['a', 'b', 'c', 'd'].includes(p.key));
  const byKey = Object.fromEntries(specs.map((s) => [s.key, s])) as Record<string, ParamSpec>;
  const rows: Array<[string, string]> = [
    ['a', 'b'],
    ['c', 'd'],
  ];
  return (
    <fieldset className="glass-soft p-3">
      <legend className="px-1 text-xs font-semibold text-[color:rgb(var(--ui-muted))]">Transformation matrix M</legend>
      <div className="flex flex-col gap-3">
        <div className="flex items-stretch gap-2">
          <div className="w-[7px] shrink-0 rounded-l-md border-y border-l border-[color:rgb(var(--ui-accent)/0.4)]" aria-hidden="true" />
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-2.5 gap-y-2.5">
            {rows.map((row) =>
              row.map((key) => (
                <label key={key} className="flex min-w-0 flex-col gap-1">
                  <span className="font-mono text-xs text-[color:rgb(var(--ui-muted))]">
                    {key === 'a' ? 'a₁₁' : key === 'b' ? 'a₁₂' : key === 'c' ? 'a₂₁' : 'a₂₂'}
                  </span>
                  <NumberBox
                    spec={byKey[key]}
                    value={Number(params[key])}
                    onCommit={(v) => onChange({ ...params, [key]: v })}
                    label={byKey[key].label}
                    compactInput
                  />
                </label>
              )),
            )}
          </div>
          <div className="w-[7px] shrink-0 rounded-r-md border-y border-r border-[color:rgb(var(--ui-accent)/0.4)]" aria-hidden="true" />
        </div>
        <div className="min-w-0 break-words text-xs leading-relaxed text-[color:rgb(var(--ui-muted))]">
          <span className="text-[color:rgb(var(--ui-muted)/0.88)]">M = </span>
          <span className="font-mono text-[color:rgb(var(--ui-accent)/0.9)]">
            [[{Number(params.a).toFixed(2)}, {Number(params.b).toFixed(2)}], [{Number(params.c).toFixed(2)}, {Number(params.d).toFixed(2)}]]
          </span>
          {!compact ? <p className="mt-1.5">Edit any entry; the grid, basis arrows and determinant recompute as you type. Each entry accepts values from −3 to 3.</p> : null}
        </div>
      </div>
    </fieldset>
  );
}

function Control({
  spec,
  value,
  allParams,
  onChange,
  idPrefix,
}: {
  spec: ParamSpec;
  value: ParamValue;
  allParams: ParameterValues;
  onChange: (value: ParamValue) => void;
  idPrefix: string;
}) {
  const id = `${idPrefix}-${spec.key}`;
  const describedBy = `${id}-desc`;
  const numeric = typeof value === 'number' ? value : Number(value);

  if (spec.kind === 'select') {
    return (
      <div>
        <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-[color:rgb(var(--ui-copy))]">
          {spec.label}
        </label>
        <select
          id={id}
          aria-describedby={spec.description ? describedBy : undefined}
          className="field cursor-pointer appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%2394A3B8%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:12px] bg-[right_12px_center] bg-no-repeat pr-9 text-[13px]"
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
        >
          {(spec.options ?? []).map((opt) => (
            <option key={String(opt.value)} value={String(opt.value)} className="bg-[color:rgb(var(--ui-panel))]">
              {opt.label}
            </option>
          ))}
        </select>
        {spec.derived ? <p className="mt-1.5 font-mono text-xs leading-relaxed text-[color:rgb(var(--ui-accent)/0.8)]">{spec.derived(allParams)}</p> : null}
        {spec.description ? (
          <p id={describedBy} className="mt-1 text-xs leading-snug text-[color:rgb(var(--ui-muted)/0.88)]">
            {spec.description}
          </p>
        ) : null}
      </div>
    );
  }

  if (spec.kind === 'text') {
    return (
      <div>
        <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-[color:rgb(var(--ui-copy))]">
          {spec.label}
        </label>
        <input
          id={id}
          type="text"
          spellCheck={false}
          autoComplete="off"
          aria-describedby={spec.description ? describedBy : undefined}
          maxLength={spec.maxLength ?? 200}
          className="field font-mono text-[12px]"
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
        />
        {spec.description ? (
          <p id={describedBy} className="mt-1 text-xs leading-snug text-[color:rgb(var(--ui-muted)/0.88)]">
            {spec.description}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-medium text-[color:rgb(var(--ui-copy))]">
          {spec.label}
        </label>
        <div className="flex items-center gap-1.5">
          <NumberBox spec={spec} value={numeric} onCommit={(v) => onChange(v)} label={`${spec.label} numeric value`} />
          {spec.unit ? <span className="min-w-[30px] text-xs text-[color:rgb(var(--ui-muted))]">{spec.unit}</span> : null}
        </div>
      </div>
      {spec.kind === 'slider' ? (
        <input
          id={id}
          type="range"
          className="range-accent w-full"
          min={spec.min}
          max={spec.max}
          step={spec.step ?? 'any'}
          value={Number.isFinite(numeric) ? numeric : spec.min ?? 0}
          aria-describedby={spec.description ? describedBy : undefined}
          aria-valuetext={`${formatParamValue(spec, value)}${spec.unit ? ' ' + spec.unit : ''}`}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      ) : null}
      {spec.derived ? <p className="mt-1 font-mono text-xs leading-relaxed text-[color:rgb(var(--ui-accent)/0.8)]">{spec.derived(allParams)}</p> : null}
      {spec.description ? (
        <p id={describedBy} className="mt-1 text-xs leading-snug text-[color:rgb(var(--ui-muted)/0.88)]">
          {spec.description}
        </p>
      ) : null}
    </div>
  );
}

export interface ParameterPanelProps {
  meta: RegisteredSimulation;
  params: ParameterValues;
  onChange: (next: ParameterValues) => void;
  compact?: boolean;
  className?: string;
  hideHeader?: boolean;
}

export function ParameterPanel({ meta, params, onChange, compact = false, className, hideHeader = false }: ParameterPanelProps) {
  const prefix = useId().replace(/:/g, '');
  const isMatrix = meta.id === 'matrix_transformations';
  const matrixKeys = new Set(['a', 'b', 'c', 'd']);
  const visibleSpecs = meta.parameters.filter((spec) => {
    if (spec.visibleWhen && !spec.visibleWhen(params)) return false;
    if (isMatrix && matrixKeys.has(spec.key)) return false;
    return true;
  });
  const defaultActive = paramsEqual(params, meta.defaultParams);

  return (
    <div className={cn('flex flex-col', className)}>
      {!hideHeader ? (
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[color:rgb(var(--ui-accent))]" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-[color:rgb(var(--ui-ink))]">Experiment controls</h2>
          </div>
          <span className="font-mono text-xs text-[color:rgb(var(--ui-muted)/0.88)]">{meta.shortTitle}</span>
        </div>
      ) : null}

      {meta.presets.length > 0 ? (
        <div className="mb-4">
          <p className="mb-2 text-xs font-semibold text-[color:rgb(var(--ui-muted)/0.88)]">Presets</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Experiment presets">
            {meta.presets.map((preset) => {
              const merged: ParameterValues = { ...meta.defaultParams };
              for (const [key, value] of Object.entries(preset.values)) {
                if (value !== undefined) merged[key] = value;
              }
              const active = paramsEqual(params, merged);
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  aria-pressed={active}
                  onClick={() => onChange(merged)}
                  className={cn('chip', active && 'chip-active')}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className={cn('space-y-4', compact && 'space-y-3.5')}>
        {isMatrix ? <MatrixField meta={meta} params={params} onChange={onChange} compact={compact} /> : null}
        {visibleSpecs.map((spec) => {
          const currentValue = params[spec.key] ?? spec.default;
          return (
            <div key={spec.key}>
              <Control spec={spec} value={currentValue} allParams={params} onChange={(v) => onChange({ ...params, [spec.key]: v })} idPrefix={prefix} />
            </div>
          );
        })}
      </div>

      <div className="mt-5 flex items-center justify-between gap-2 border-t border-[color:rgb(var(--ui-line)/0.54)] pt-4">
        <p className="text-xs leading-snug text-[color:rgb(var(--ui-muted)/0.88)]">
          {compact ? 'Values validated by the engine.' : 'All values are validated before the mathematical engine runs.'}
        </p>
        <button type="button" className="btn-secondary shrink-0 px-3 py-1.5 text-[13px]" onClick={() => onChange({ ...meta.defaultParams })} disabled={defaultActive}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset
        </button>
      </div>
    </div>
  );
}
