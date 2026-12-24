import { useMemo, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { ParameterValues } from '../simulations/types';
import type { RegisteredSimulation } from '../simulations/registry';
import { SimulationRendererHost } from './renderers';
import { useAnimationClock } from './SimulationStage';
import { usePrefersReducedMotion } from '../lib/hooks';
import { cn } from '../lib/format';

export interface MiniPreviewProps {
  meta: RegisteredSimulation;
  params?: ParameterValues;
  animate?: boolean;
  className?: string;
  aspect?: 'video' | 'square' | 'wide';
}

/** A compact, real rendering of a simulation — animated on the landing hero, a computed snapshot in library cards. */
export function MiniPreview({ meta, params, animate = false, className, aspect = 'video' }: MiniPreviewProps) {
  const merged = useMemo(() => ({ ...meta.defaultParams, ...(params ?? {}) }), [meta, params]);
  const result = useMemo(() => {
    try {
      return meta.compute(merged);
    } catch {
      return null;
    }
  }, [meta, merged]);
  const reduced = usePrefersReducedMotion();
  const [playing, setPlaying] = useState(!reduced);
  const duration = result?.duration ?? 1;
  const clock = useAnimationClock(duration, animate && playing && !reduced, 1, 0);
  const snapshotTime = duration * (meta.previewAt ?? 0.5);
  const time = animate ? clock : meta.playbackMode === 'static' ? 0 : snapshotTime;

  return (
    <div
      className={cn(
        'scientific-grid relative overflow-hidden rounded-xl border border-[color:rgb(var(--ui-line)/0.63)]',
        aspect === 'square' ? 'aspect-square' : aspect === 'wide' ? 'aspect-[2/1]' : 'aspect-[16/10]',
        className,
      )}
    >
      {result ? (
        <SimulationRendererHost meta={meta} params={merged} result={result} time={time} compact />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-[color:rgb(var(--ui-muted))]">
          Preview unavailable for these parameters.
        </div>
      )}
      {animate && result && meta.playbackMode !== 'static' ? (
        <>
          <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border border-[color:rgb(var(--ui-line)/0.9)] bg-[color:rgb(var(--ui-panel))] px-2 py-1 text-[9px] font-semibold text-[color:rgb(var(--ui-muted))]">
            <span className={cn('h-1.5 w-1.5 rounded-full', playing && !reduced ? 'bg-[color:rgb(var(--ui-success))]' : 'bg-[color:rgb(var(--ui-muted))]')} aria-hidden="true" />
            {reduced ? 'Reduced motion' : playing ? 'Live preview' : 'Paused'}
          </span>
          <button
            type="button"
            onClick={() => setPlaying((v) => !v)}
            className="absolute bottom-2.5 right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[color:rgb(var(--ui-line)/0.9)] bg-[color:rgb(var(--ui-panel))] text-[color:rgb(var(--ui-copy))] transition-colors hover:border-[color:rgb(var(--ui-accent)/0.4)] hover:text-[color:rgb(var(--ui-accent))]"
            aria-label={playing ? 'Pause preview' : 'Play preview'}
            title={playing ? 'Pause preview' : 'Play preview'}
          >
            {playing && !reduced ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>
        </>
      ) : null}
    </div>
  );
}
