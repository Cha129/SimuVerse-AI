import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Maximize2, Minimize2, Pause, Play, RotateCcw } from 'lucide-react';
import type { ParameterValues, SimulationResult } from '../simulations/types';
import type { RegisteredSimulation } from '../simulations/registry';
import { SimulationRendererHost } from './renderers';
import { cn } from '../lib/format';

/** requestAnimationFrame clock. Cleans up on pause/unmount and wraps by duration. */
export function useAnimationClock(duration: number, playing: boolean, speed: number, resetToken: number): number {
  const [time, setTime] = useState(0);

  useEffect(() => {
    setTime(0);
  }, [resetToken]);

  useEffect(() => {
    if (duration > 0) {
      setTime((current) => (current >= duration ? current % duration : current));
    }
  }, [duration]);

  useEffect(() => {
    if (!playing || duration <= 0) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (dt > 0) {
        setTime((current) => (current + dt * speed) % duration);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration, speed]);

  return time;
}

export interface StageViewProps {
  meta: RegisteredSimulation;
  params: ParameterValues;
  result: SimulationResult;
  time: number;
  playing?: boolean;
  onTogglePlay?: () => void;
  onRestart?: () => void;
  speed?: number;
  onSpeedChange?: (speed: number) => void;
  showToolbar?: boolean;
  frameOverride?: number | null;
  extraControls?: ReactNode;
}

export function StageView({
  meta,
  params,
  result,
  time,
  playing = false,
  onTogglePlay,
  onRestart,
  speed = 1,
  onSpeedChange,
  showToolbar = true,
  frameOverride = null,
  extraControls,
}: StageViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const isStatic = meta.playbackMode === 'static';
  const duration = result.duration > 0 ? result.duration : 1;
  const local = ((time % duration) + duration) % duration;
  const progress = Math.min(1, Math.max(0, local / duration));

  useEffect(() => {
    const handler = () => setIsFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen();
      }
    } catch {
      // Fullscreen can be blocked by an embedding frame; the rest of the app remains usable.
    }
  }, []);

  const progressLabel = isStatic
    ? 'Updates instantly'
    : meta.playbackMode === 'progress'
      ? `Run ${Math.round(progress * 100)}%`
      : `t = ${local.toFixed(2)} s`;

  return (
    <div
      ref={containerRef}
      className={cn(
        'panel flex flex-col overflow-hidden',
        isFullscreen && 'fixed inset-0 z-[90] h-screen w-screen rounded-none border-0 bg-[color:rgb(var(--ui-recess))] p-3 sm:p-5',
      )}
    >
      {showToolbar ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-[color:rgb(var(--ui-line)/0.54)] bg-[color:rgb(var(--ui-panel))] px-3 py-2">
          {!isStatic ? (
            <>
              <button
                type="button"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[color:rgb(var(--ui-accent))] px-2.5 text-xs font-semibold text-[color:rgb(var(--ui-recess))] transition-colors hover:bg-[color:rgb(var(--ui-panel))]"
                onClick={onTogglePlay}
                aria-label={playing ? 'Pause simulation' : 'Play simulation'}
              >
                {playing ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button type="button" className="btn-icon h-8 w-8" onClick={onRestart} aria-label="Restart simulation" title="Restart">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <div className="mx-1 hidden h-5 w-px bg-[color:rgb(var(--ui-ink)/0.1)] sm:block" aria-hidden="true" />
              <div className="flex min-w-[100px] flex-1 items-center gap-2">
                <div className="h-1.5 min-w-[50px] flex-1 overflow-hidden rounded-full bg-[color:rgb(var(--ui-ink)/0.07)]" role="progressbar" aria-label="Simulation progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                  <div className="h-full rounded-full transition-[width] duration-100 bg-[color:rgb(var(--ui-panel))]" style={{ width: `${progress * 100}%` }} />
                </div>
                <span className="whitespace-nowrap font-mono text-xs text-[color:rgb(var(--ui-muted))]">{progressLabel}</span>
              </div>
              <label className="sr-only" htmlFor={`speed-${meta.id}`}>
                Simulation speed
              </label>
              <select
                id={`speed-${meta.id}`}
                className="h-8 cursor-pointer rounded-lg border border-[color:rgb(var(--ui-line)/0.9)] bg-[color:rgb(var(--ui-ink)/0.035)] px-2 font-mono text-xs text-[color:rgb(var(--ui-copy))] focus:border-[color:rgb(var(--ui-accent)/0.6)] focus:outline-none"
                value={String(speed)}
                onChange={(e) => onSpeedChange?.(Number(e.target.value))}
                title="Simulation speed"
              >
                {[0.5, 1, 1.5, 2].map((s) => (
                  <option key={s} value={String(s)} className="bg-[color:rgb(var(--ui-panel))]">
                    {s}×
                  </option>
                ))}
              </select>
              {extraControls}
            </>
          ) : (
            <>
              <span className="inline-flex h-8 items-center gap-2 rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-ink)/0.03)] px-2.5 text-xs font-medium text-[color:rgb(var(--ui-muted))]">
                <span className="h-1.5 w-1.5 rounded-full bg-[color:rgb(var(--ui-success))]" aria-hidden="true" />
                Live · updates instantly
              </span>
              <div className="flex-1" />
              {extraControls}
            </>
          )}
          <button type="button" className="btn-icon h-8 w-8" onClick={toggleFullscreen} aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'} title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>
        </div>
      ) : null}

      <div
        className={cn(
          'scientific-grid relative w-full overflow-hidden',
          isFullscreen ? 'min-h-0 flex-1' : 'aspect-[16/10] min-h-[280px] sm:aspect-[16/9] sm:min-h-[320px]',
        )}
      >
        <SimulationRendererHost meta={meta} params={params} result={result} time={time} frameOverride={frameOverride} />
        {!showToolbar ? (
          <button
            type="button"
            className="absolute right-2 top-2 z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[color:rgb(var(--ui-line)/0.9)] bg-[color:rgb(var(--ui-panel))] text-[color:rgb(var(--ui-muted))] transition-colors hover:text-[color:rgb(var(--ui-ink))]"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export interface SimulationStageProps extends Omit<StageViewProps, 'time'> {
  resetToken: number;
}

/** Lab stage that owns its own animation clock so 60 fps updates stay inside this component. */
export function SimulationStage({ resetToken, playing = false, speed = 1, ...rest }: SimulationStageProps) {
  const effectivePlaying = playing && rest.meta.playbackMode !== 'static';
  const time = useAnimationClock(rest.result.duration, effectivePlaying, speed, resetToken);
  return <StageView {...rest} playing={playing} speed={speed} time={time} />;
}
