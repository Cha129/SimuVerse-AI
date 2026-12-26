import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CircleCheck,
  GitCompareArrows,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  TriangleAlert,
} from 'lucide-react';
import { ALL_DIFFICULTIES, DIFFICULTY_LABELS, categoryLabel, getSimulation, type RegisteredSimulation } from '../simulations/registry';
import type { Difficulty, ParameterValues, SimulationResult } from '../simulations/types';
import { ParameterPanel } from '../components/ParameterPanel';
import { ResultCharts } from '../components/ResultCharts';
import { StageView, useAnimationClock } from '../components/SimulationStage';
import { SimIcon } from '../components/icons';
import { compareResults } from '../lib/compare';
import { paramsEqual, sanitizeParams } from '../lib/validation';
import { createNotebook, exactParams, readNotebook, type NotebookEntry } from '../lib/notebook';
import { recordComparison, resolveNotebook } from '../lib/notebookWorkflow';
import { useNotebookDraft } from '../lib/useNotebookDraft';
import { usePrefersReducedMotion } from '../lib/hooks';
import { cn } from '../lib/format';
import type { DemoTourId } from '../lib/demoTypes';

interface CompareLocationState {
  tour?: DemoTourId;
  a?: ParameterValues;
  b?: ParameterValues;
  difficulty?: Difficulty;
  aLabel?: string;
  bLabel?: string;
  title?: string;
  prompt?: string;
  learningObjectives?: string[];
  predictionQuestion?: string;
}

function computeSafe(meta: RegisteredSimulation, params: ParameterValues): { result: SimulationResult | null; error: string | null } {
  try {
    if (!exactParams(meta, params)) return { result: null, error: 'Enter a complete, valid parameter configuration.' };
    return { result: meta.compute(params), error: null };
  } catch (error) {
    return { result: null, error: error instanceof Error ? error.message : 'The engine rejected these parameters.' };
  }
}

export default function Compare() {
  const { simulationId } = useParams();
  const location = useLocation();
  return <CompareSession key={`${simulationId ?? 'missing'}:${location.key}`} />;
}

function CompareSession() {
  const { simulationId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const meta = getSimulation(simulationId);
  const incoming = (location.state ?? null) as CompareLocationState | null;
  const notebookId = new URLSearchParams(location.search).get('notebook');
  const [restored] = useState(() => notebookId && meta ? resolveNotebook(readNotebook().entries, notebookId, meta.id, true) : null);
  const state = restored ? { ...incoming, a: restored.current, b: restored.currentB, aLabel: restored.labels?.[0], bLabel: restored.labels?.[1],
    difficulty: restored.difficulty, title: restored.title, prompt: restored.prompt, learningObjectives: restored.objectives } : incoming;
  const reduced = usePrefersReducedMotion();

  if (!meta) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <p className="eyebrow">Unknown comparison</p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-ink">That simulation does not exist in the registry.</h1>
        <Link to="/library" className="btn-primary mt-6">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to the library
        </Link>
      </div>
    );
  }
  if (!meta.compare.enabled) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <p className="eyebrow">Comparison unavailable</p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-ink">This simulation does not support side-by-side comparison.</h1>
        <Link to={`/lab/${meta.id}`} className="btn-primary mt-6">
          Open the laboratory instead
        </Link>
      </div>
    );
  }
  if (notebookId && !restored) return <div className="panel mx-auto my-12 max-w-xl p-6" role="alert">This notebook comparison is missing or invalid. Neither scenario was replaced. <Link className="text-accent" to="/experiments">Return to My Experiments</Link>.</div>;
  return <CompareWorkspace meta={meta} state={state} navigate={navigate} reducedMotion={reduced} restored={restored} />;
}

function CompareWorkspace({
  meta,
  state,
  navigate,
  reducedMotion,
  restored,
}: {
  meta: RegisteredSimulation;
  state: CompareLocationState | null;
  navigate: ReturnType<typeof useNavigate>;
  reducedMotion: boolean;
  restored: NotebookEntry | null;
}) {
  const initial = useMemo(() => {
    if (restored?.currentB) return { a: restored.current, b: restored.currentB };
    const a = sanitizeParams(meta, state?.a ?? meta.defaultParams).params;
    const b = sanitizeParams(meta, { ...meta.defaultParams, ...(state?.b ?? meta.compare.defaultB) }).params;
    return { a, b };
    // Mounted once per navigation; route remounts via key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta]);

  const [a, setA] = useState<ParameterValues>(initial.a);
  const [b, setB] = useState<ParameterValues>(initial.b);
  const [difficulty, setDifficulty] = useState<Difficulty>(state?.difficulty ?? meta.difficulty);
  const isStatic = meta.playbackMode === 'static';
  const [playing, setPlaying] = useState<boolean>(!isStatic && !reducedMotion);
  const [speed, setSpeed] = useState(1);
  const [resetToken, setResetToken] = useState(0);
  const labelA = state?.aLabel ?? meta.compare.aLabel;
  const labelB = state?.bLabel ?? meta.compare.bLabel;
  const { entry, status, schedule, commit } = useNotebookDraft(() => restored ?? createNotebook(meta, initial.a, {
    title: state?.title ?? `${meta.title}: ${labelA} vs ${labelB}`, difficulty, second: initial.b, labels: [labelA, labelB],
    prompt: state?.prompt, objectives: state?.learningObjectives, predictionQuestion: state?.predictionQuestion,
  }), Boolean(restored), true);

  useEffect(() => {
    if (reducedMotion) setPlaying(false);
  }, [reducedMotion]);

  const resA = useMemo(() => computeSafe(meta, a), [meta, a]);
  const resB = useMemo(() => computeSafe(meta, b), [meta, b]);
  const previous = useRef({ a, b, difficulty });
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = { a, b, difficulty };
    if (paramsEqual(old.a, a) && paramsEqual(old.b, b) && old.difficulty === difficulty) return;
    if (!resA.result?.valid || !resB.result?.valid) return;
    const first = resA.result, second = resB.result;
    schedule((draft) => recordComparison(draft, a, b, first, second, difficulty));
  }, [a, b, difficulty, resA.result, resB.result, schedule]);
  const savePair = () => {
    const first = resA.result, second = resB.result;
    if (!first?.valid || !second?.valid) return;
    commit((draft) => recordComparison(draft, a, b, first, second, difficulty));
  };
  const summary = useMemo(
    () => (resA.result && resB.result ? compareResults(meta, a, b, resA.result, resB.result) : null),
    [a, b, meta, resA.result, resB.result],
  );

  const restart = useCallback(() => {
    setResetToken((t) => t + 1);
    if (!isStatic) setPlaying(true);
  }, [isStatic]);

  const resetPair = () => {
    setA({ ...meta.defaultParams });
    setB(sanitizeParams(meta, { ...meta.defaultParams, ...meta.compare.defaultB }).params);
    setResetToken((t) => t + 1);
  };

  const openInLab = (which: 'A' | 'B') => {
    const params = which === 'A' ? a : b;
    navigate(`/lab/${meta.id}`, {
      state: {
        params,
        difficulty,
        title: `${meta.title} — ${which === 'A' ? labelA : labelB}`,
        description: `Opened from comparison mode (${which === 'A' ? labelA : labelB}). Adjust the parameters and continue exploring.`,
      },
    });
  };

  return (
    <div className="mx-auto max-w-[1560px] px-3 py-5 sm:px-5 lg:px-6 lg:py-7">
      {/* Header */}
      <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
            <Link to="/library" className="transition-colors hover:text-ink">
              Library
            </Link>
            <span aria-hidden="true">/</span>
            <Link to={`/lab/${meta.id}`} className="transition-colors hover:text-ink">
              {meta.title}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-slate-300">Compare</span>
          </nav>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet/25 bg-violet/10 text-violet">
              <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
            </span>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              {state?.title ?? `${meta.title}: side by side`}
            </h1>
          </div>
          <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-muted">
            {meta.compare.note ?? 'Adjust each side independently. Playback, speed and restart are synchronised, while every measurement comes from its own deterministic run.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10.5px] text-muted sm:inline-flex">{categoryLabel(meta.category)}</span>
          <label htmlFor="compare-level" className="sr-only">
            Explanation level for any Copilot use
          </label>
          <select
            id="compare-level"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as Difficulty)}
            className="h-8 cursor-pointer rounded-lg border border-white/10 bg-white/[0.035] px-2 text-[11px] text-slate-200 focus:border-accent/60 focus:outline-none"
          >
            {ALL_DIFFICULTIES.map((d) => (
              <option key={d} value={d} className="bg-[#0b1322]">
                Level: {DIFFICULTY_LABELS[d]}
              </option>
            ))}
          </select>
          <button type="button" className="btn-secondary px-3 py-1.5 text-[11.5px]" onClick={resetPair}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset pair
          </button>
          <button type="button" className="btn-primary px-3 py-1.5 text-[11.5px]" disabled={!resA.result?.valid || !resB.result?.valid} onClick={savePair}>Save comparison</button>
        </div>
      </div>
      <section className="mb-4 flex flex-wrap items-center gap-3 text-xs text-muted" aria-label="Comparison notebook">
        <span role="status">{status}</span>
        {status === 'Saved on this device' ? <Link className="text-accent" to={`/experiments?record=${entry.id}`}>Add observations or conclusion</Link> : null}
        <Link className="text-accent" to="/experiments">My Experiments</Link>
      </section>

      {resA.result && resB.result ? (
        <>
          <SyncedStages
            meta={meta}
            a={a}
            b={b}
            resA={resA.result}
            resB={resB.result}
            labelA={labelA}
            labelB={labelB}
            playing={playing}
            onTogglePlay={() => setPlaying((p) => !p)}
            onRestart={restart}
            speed={speed}
            onSpeedChange={setSpeed}
            resetToken={resetToken}
          />

          {summary ? (
            <section className="panel mt-4 p-4 sm:p-5" aria-labelledby="compare-summary-title">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="eyebrow">What the numbers show</p>
                  <h2 id="compare-summary-title" className="mt-1 font-display text-lg font-semibold leading-snug text-ink">
                    {summary.headline}
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-success/20 bg-success/[0.07] px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-wider text-success">
                  <CircleCheck className="h-3 w-3" aria-hidden="true" />
                  From calculated values
                </span>
              </div>
              <ul className="mt-3.5 space-y-2">
                {summary.bullets.map((bullet) => (
                  <li key={bullet} className="flex gap-2.5 text-[12.5px] leading-relaxed text-slate-300">
                    <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 border-t border-white/[0.06] pt-2.5 text-[10.5px] leading-snug text-muted/70">
                This summary is generated locally from the two engine outputs shown below. It is not an AI claim and it remains available offline.
              </p>
            </section>
          ) : null}

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <CompareColumn
              meta={meta}
              side="A"
              label={labelA}
              tone="accent"
              params={a}
              onParamsChange={setA}
              result={resA.result}
              onOpenLab={() => openInLab('A')}
            />
            <CompareColumn
              meta={meta}
              side="B"
              label={labelB}
              tone="violet"
              params={b}
              onParamsChange={setB}
              result={resB.result}
              onOpenLab={() => openInLab('B')}
            />
          </div>
        </>
      ) : (
        <div className="panel flex flex-col items-center px-6 py-16 text-center" role="alert">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-warning/25 bg-warning/10 text-warning">
            <TriangleAlert className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-display text-xl font-semibold text-ink">One of the configurations cannot be simulated</h2>
          <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-muted">{resA.error ?? resB.error ?? 'The engine rejected the parameters.'}</p>
          <button type="button" className="btn-primary mt-5" onClick={resetPair}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset both configurations
          </button>
        </div>
      )}
    </div>
  );
}

function SyncedStages({
  meta,
  a,
  b,
  resA,
  resB,
  labelA,
  labelB,
  playing,
  onTogglePlay,
  onRestart,
  speed,
  onSpeedChange,
  resetToken,
}: {
  meta: RegisteredSimulation;
  a: ParameterValues;
  b: ParameterValues;
  resA: SimulationResult;
  resB: SimulationResult;
  labelA: string;
  labelB: string;
  playing: boolean;
  onTogglePlay: () => void;
  onRestart: () => void;
  speed: number;
  onSpeedChange: (value: number) => void;
  resetToken: number;
}) {
  const isStatic = meta.playbackMode === 'static';
  const sharedDuration = Math.max(resA.duration || 1, resB.duration || 1);
  const sharedTime = useAnimationClock(sharedDuration, playing && !isStatic, speed, resetToken);
  // Physical-time labs share real seconds so the faster system visibly completes more cycles.
  // Progress-driven labs normalise both runs to the same 0–100% so convergence behaviour lines up.
  const timeA = isStatic ? 0 : meta.playbackMode === 'progress' ? (sharedTime / sharedDuration) * resA.duration : sharedTime;
  const timeB = isStatic ? 0 : meta.playbackMode === 'progress' ? (sharedTime / sharedDuration) * resB.duration : sharedTime;

  return (
    <section aria-label="Synchronised simulation comparison">
      <div className="panel mb-3 flex flex-wrap items-center gap-2 px-3 py-2">
        {!isStatic ? (
          <>
            <button type="button" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-2.5 text-xs font-semibold text-night transition-colors hover:bg-[#5be2f5]" onClick={onTogglePlay} aria-label={playing ? 'Pause both simulations' : 'Play both simulations'}>
              {playing ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
              {playing ? 'Pause both' : 'Play both'}
            </button>
            <button type="button" className="btn-icon h-8 w-8" onClick={onRestart} aria-label="Restart both simulations" title="Restart both">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span className="mx-1 inline-flex items-center gap-1.5 rounded-full border border-accent/20 bg-accent/[0.06] px-2.5 py-1 text-[10px] font-medium text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
              Synchronised clock
            </span>
            <div className="ml-auto flex items-center gap-2">
              <label htmlFor="compare-speed" className="text-[10.5px] text-muted">
                Speed
              </label>
              <select
                id="compare-speed"
                value={String(speed)}
                onChange={(e) => onSpeedChange(Number(e.target.value))}
                className="h-8 cursor-pointer rounded-lg border border-white/10 bg-white/[0.035] px-2 font-mono text-[11px] text-slate-200 focus:border-accent/60 focus:outline-none"
              >
                {[0.5, 1, 1.5, 2].map((s) => (
                  <option key={s} value={String(s)} className="bg-[#0b1322]">
                    {s}×
                  </option>
                ))}
              </select>
            </div>
          </>
        ) : (
          <>
            <span className="inline-flex h-8 items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 text-[11px] font-medium text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
              Both configurations update instantly
            </span>
            <span className="ml-auto text-[10.5px] text-muted">Edit either matrix or function below</span>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <div className="mb-2 flex items-center justify-between gap-2 px-1">
            <span className="inline-flex items-center gap-2 text-[12px] font-semibold text-ink">
              <span className="rounded-md border border-accent/30 bg-accent/10 px-1.5 py-0.5 font-mono text-[10px] text-accent">A</span>
              {labelA}
            </span>
            <span className="text-[10px] text-muted/70">{meta.playbackMode === 'time' ? 'runs in real simulation seconds' : meta.playbackMode === 'progress' ? 'same 0–100% progress' : 'instant'}</span>
          </div>
          <StageView meta={meta} params={a} result={resA} time={timeA} showToolbar={false} />
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between gap-2 px-1">
            <span className="inline-flex items-center gap-2 text-[12px] font-semibold text-ink">
              <span className="rounded-md border border-violet/30 bg-violet/10 px-1.5 py-0.5 font-mono text-[10px] text-violet">B</span>
              {labelB}
            </span>
            <span className="text-[10px] text-muted/70">{meta.playbackMode === 'time' ? 'runs in real simulation seconds' : meta.playbackMode === 'progress' ? 'same 0–100% progress' : 'instant'}</span>
          </div>
          <StageView meta={meta} params={b} result={resB} time={timeB} showToolbar={false} />
        </div>
      </div>
    </section>
  );
}

function CompareColumn({
  meta,
  side,
  label,
  tone,
  params,
  onParamsChange,
  result,
  onOpenLab,
}: {
  meta: RegisteredSimulation;
  side: 'A' | 'B';
  label: string;
  tone: 'accent' | 'violet';
  params: ParameterValues;
  onParamsChange: (next: ParameterValues) => void;
  result: SimulationResult;
  onOpenLab: () => void;
}) {
  const toneClass = tone === 'accent' ? 'border-accent/30 bg-accent/10 text-accent' : 'border-violet/30 bg-violet/10 text-violet';
  const toneDot = tone === 'accent' ? 'bg-accent' : 'bg-violet';
  return (
    <section className="panel flex min-w-0 flex-col p-4 sm:p-5" aria-label={`Configuration ${side}: ${label}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
        <div className="flex items-center gap-2">
          <span className={cn('rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold', toneClass)}>{side}</span>
          <h2 className="font-display text-base font-semibold text-ink">{label}</h2>
        </div>
        <button type="button" className="btn-secondary px-2.5 py-1 text-[11px]" onClick={onOpenLab}>
          <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
          Open {side} in lab
        </button>
      </div>

      <div className="mt-4">
        <ParameterPanel meta={meta} params={params} onChange={onParamsChange} compact hideHeader className="min-w-0" />
      </div>

      <div className="mt-5 border-t border-white/[0.06] pt-4">
        <h3 className="mb-2 font-display text-sm font-semibold text-ink">Computed measurements</h3>
        <dl className="grid grid-cols-2 gap-2">
          {result.measurements.map((m) => (
            <div key={m.label} className="rounded-lg border border-white/[0.06] bg-white/[0.022] px-2.5 py-2">
              <dt className="flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-wide text-muted/80">
                <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', toneDot)} aria-hidden="true" />
                <span className="truncate">{m.label}</span>
              </dt>
              <dd className="mt-0.5 break-words font-mono text-[14px] font-semibold leading-snug text-ink">
                {m.value}
                {m.unit ? <span className="ml-1 text-[10px] font-normal text-muted">{m.unit}</span> : null}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-[10.5px] leading-snug text-muted/70">{result.summary}</p>
      </div>

      {result.graphs.length > 0 ? (
        <div className="mt-4">
          <h3 className="mb-2 font-display text-sm font-semibold text-ink">Charts for {side}</h3>
          <ResultCharts graphs={result.graphs} compact />
        </div>
      ) : null}
    </section>
  );
}
