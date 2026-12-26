import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  GitCompareArrows,
  PanelLeft,
  PanelRight,
  RotateCcw,
  Save,
  SkipForward,
  Sparkles,
  TriangleAlert,
  X,
} from 'lucide-react';
import { ALL_DIFFICULTIES, DIFFICULTY_LABELS, categoryLabel, getSimulation } from '../simulations/registry';
import type { Difficulty, ParameterValues } from '../simulations/types';
import type { KMeansData } from '../simulations/kmeansClustering/engine';
import { ParameterPanel } from '../components/ParameterPanel';
import { SimulationStage } from '../components/SimulationStage';
import { ResultCharts } from '../components/ResultCharts';
import { Copilot } from '../components/Copilot';
import { LearningCycle } from '../components/LearningCycle';
import { SimIcon } from '../components/icons';
import { sanitizeParams, validateParams } from '../lib/validation';
import { captureRun, createNotebook, EMPTY_PROGRESS, notebookId, readNotebook, type NotebookEntry, type NotebookProgress } from '../lib/notebook';
import { recordExperiment, resolveNotebook } from '../lib/notebookWorkflow';
import { useNotebookDraft } from '../lib/useNotebookDraft';
import { paramsEqual } from '../lib/validation';
import { useEscapeKey } from '../lib/hooks';
import { cn } from '../lib/format';
import type { DemoTourId } from '../lib/demoTypes';

interface LabLocationState {
  tour?: DemoTourId;
  params?: ParameterValues;
  difficulty?: Difficulty;
  title?: string;
  description?: string;
  learningObjectives?: string[];
  predictionQuestion?: string;
  caveats?: string[];
  savedId?: string;
  name?: string;
  prompt?: string;
}

const toneText: Record<string, string> = {
  accent: 'text-accent',
  violet: 'text-violet',
  success: 'text-success',
  warning: 'text-amber-300',
  neutral: 'text-ink',
};

const toneDot: Record<string, string> = {
  accent: 'bg-accent',
  violet: 'bg-violet',
  success: 'bg-success',
  warning: 'bg-warning',
  neutral: 'bg-muted/70',
};

function SaveDialog({
  open,
  initialName,
  simulationTitle,
  updating,
  onClose,
  onSave,
}: {
  open: boolean;
  initialName: string;
  simulationTitle: string;
  updating: boolean;
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState(initialName);
  useEffect(() => {
    if (open) setName(initialName);
  }, [open, initialName]);
  useEscapeKey(onClose, open);
  if (!open) return null;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length === 0) return;
    onSave(trimmed);
  };
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="panel w-full max-w-md p-5 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="save-dialog-title">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow">My Experiments</p>
            <h2 id="save-dialog-title" className="mt-1 font-display text-xl font-semibold text-ink">
              {updating ? 'Update saved experiment' : 'Save this experiment'}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              {simulationTitle} will be stored in this browser’s local storage with its current parameters. No account is needed, and nothing is uploaded.
            </p>
          </div>
          <button type="button" className="btn-icon h-8 w-8" onClick={onClose} aria-label="Close save dialog">
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        <form onSubmit={submit} className="mt-5">
          <label htmlFor="save-name" className="mb-1.5 block text-xs font-medium text-slate-300">
            Experiment name
          </label>
          <input id="save-name" autoFocus type="text" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="field" placeholder="e.g. Moon pendulum — large amplitude" />
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={name.trim().length === 0}>
              <Save className="h-4 w-4" aria-hidden="true" />
              {updating ? 'Update experiment' : 'Save experiment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Lab() {
  const { simulationId } = useParams();
  const location = useLocation();
  return <LabSession key={`${simulationId ?? 'missing'}:${location.key}`} />;
}

function LabSession() {
  const { simulationId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const meta = getSimulation(simulationId);
  const incoming = (location.state ?? null) as LabLocationState | null;
  const notebookId = new URLSearchParams(location.search).get('notebook');
  const [restored] = useState(() => notebookId && meta ? resolveNotebook(readNotebook().entries, notebookId, meta.id, false) : null);
  const state = restored ? { ...incoming, params: restored.current, difficulty: restored.difficulty, title: restored.title, name: restored.title,
    description: restored.overview, learningObjectives: restored.objectives, predictionQuestion: restored.predictionQuestion, prompt: restored.prompt } : incoming;

  if (!meta) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <p className="eyebrow">Unknown laboratory</p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-ink">That simulation does not exist in the registry.</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">SimuVerse AI only opens simulations that are actually implemented. Browse the library to choose a working laboratory.</p>
        <Link to="/library" className="btn-primary mt-6">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to the library
        </Link>
      </div>
    );
  }

  if (notebookId && !restored) return <div className="panel mx-auto my-12 max-w-xl p-6" role="alert">This notebook experiment is missing or invalid. <Link className="text-accent" to="/experiments">Return to My Experiments</Link>.</div>;
  return <LabWorkspace meta={meta} locationState={state} navigate={navigate} restored={restored} />;
}

function LabWorkspace({
  meta,
  locationState: state,
  navigate,
  restored,
}: {
  meta: NonNullable<ReturnType<typeof getSimulation>>;
  locationState: LabLocationState | null;
  navigate: ReturnType<typeof useNavigate>;
  restored: NotebookEntry | null;
}) {
  const initial = useMemo(() => {
    const sanitized = restored ? { params: restored.current, caveats: [] } : sanitizeParams(meta, state?.params ?? meta.defaultParams);
    return {
      params: sanitized.params,
      caveats: [...(state?.caveats ?? []), ...sanitized.caveats],
      difficulty: state?.difficulty ?? meta.difficulty,
      predictionQuestion: state?.predictionQuestion || meta.learning.predictionQuestion,
      objectives: state?.learningObjectives && state.learningObjectives.length > 0 ? state.learningObjectives : meta.learning.objectives.slice(0, 4),
    };
    // Initial state is intentionally computed once per mounted session (the route remounts per navigation).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta]);

  const isAnimated = meta.playbackMode !== 'static';
  const [params, setParams] = useState<ParameterValues>(initial.params);
  const [difficulty, setDifficulty] = useState<Difficulty>(initial.difficulty);
  const [playing, setPlaying] = useState<boolean>(() => {
    if (!isAnimated) return false;
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [speed, setSpeed] = useState(1);
  const [resetToken, setResetToken] = useState(0);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [saveOpen, setSaveOpen] = useState(false);
  const [progress, setProgress] = useState(restored?.progress ?? EMPTY_PROGRESS);
  const { entry, status, commit, schedule, flush } = useNotebookDraft(() => restored ?? createNotebook(meta, initial.params, {
    title: state?.name ?? state?.title, prompt: state?.prompt, overview: state?.description, objectives: initial.objectives,
    difficulty: initial.difficulty, predictionQuestion: initial.predictionQuestion,
  }), Boolean(restored), true);
  const [toast, setToast] = useState<string | null>(null);
  const [stepMode, setStepMode] = useState(false);
  const [frameIndex, setFrameIndex] = useState(0);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const computed = useMemo(() => {
    const validation = validateParams(meta, params);
    if (!validation.success) return { result: null, error: validation.errors.join(' ') };
    try {
      return { result: meta.compute(validation.data), error: null };
    } catch (error) {
      return { result: null, error: error instanceof Error ? error.message : 'The engine rejected these parameters.' };
    }
  }, [meta, params]);
  const result = computed.result;
  const previous = useRef({ params, difficulty, progress });
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = { params, difficulty, progress };
    if (paramsEqual(old.params, params) && old.difficulty === difficulty && old.progress === progress) return;
    const update = (draft: NotebookEntry) => recordExperiment(draft, params, result, progress, difficulty);
    if (old.progress.unlocked !== progress.unlocked || old.progress.completed !== progress.completed) commit(update);
    else schedule(update);
  }, [params, difficulty, progress, result, commit, schedule]);

  const kmeansFrames = meta.id === 'kmeans_clustering' && result ? (result.data as KMeansData).frames.length : 0;

  const handleParamsChange = useCallback(
    (next: ParameterValues) => {
      setParams(next);
      if (meta.id === 'kmeans_clustering') {
        setStepMode(false);
        setFrameIndex(0);
      }
    },
    [meta.id],
  );

  const restart = useCallback(() => {
    setResetToken((t) => t + 1);
    if (isAnimated) setPlaying(true);
    if (stepMode) {
      setStepMode(false);
      setFrameIndex(0);
    }
  }, [isAnimated, stepMode]);

  const togglePlay = useCallback(() => {
    if (stepMode) {
      setStepMode(false);
      setPlaying(true);
      return;
    }
    setPlaying((p) => !p);
  }, [stepMode]);

  const runFromCycle = useCallback(() => {
    setResetToken((t) => t + 1);
    if (isAnimated) setPlaying(true);
    if (stepMode) {
      setStepMode(false);
      setFrameIndex(0);
    }
  }, [isAnimated, stepMode]);

  const compareHref = `/compare/${meta.id}`;
  const goCompare = () => {
    const defaultB = { ...meta.defaultParams, ...meta.compare.defaultB };
    const cleanB = sanitizeParams(meta, defaultB).params;
    navigate(compareHref, {
      state: {
        a: params,
        b: cleanB,
        difficulty,
        aLabel: 'Current configuration',
        bLabel: 'Configuration B',
        prompt: state?.prompt,
        learningObjectives: initial.objectives,
        predictionQuestion: initial.predictionQuestion,
      },
    });
  };

  const handleSave = (name: string) => {
    if (!result?.valid) { setToast('Resolve the invalid configuration before saving a run.'); return; }
    const ok = commit((draft) => ({ ...recordExperiment(draft, params, result, progress, difficulty, true), title: name.trim().slice(0, 120) || draft.title }));
    setToast(ok ? 'Experiment saved to My Experiments.' : 'Could not save. Check browser storage and retry.');
    if (!ok) return;
    setSaveOpen(false);
  };

  const displayTitle = state?.title?.trim() || meta.title;
  const displayDescription = state?.description?.trim() || meta.description;
  const caveats = initial.caveats;

  const stepControls =
    meta.id === 'kmeans_clustering' && result ? (
      <div className="flex items-center gap-1">
        {stepMode ? (
          <>
            <button
              type="button"
              className="btn-icon h-8 w-8"
              onClick={() => setFrameIndex((i) => Math.max(0, i - 1))}
              disabled={frameIndex <= 0}
              aria-label="Previous K-means frame"
              title="Previous frame"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span className="whitespace-nowrap px-1 font-mono text-[10px] text-muted" aria-live="polite">
              Frame {Math.min(frameIndex + 1, kmeansFrames)}/{kmeansFrames}
            </span>
            <button
              type="button"
              className="btn-icon h-8 w-8"
              onClick={() => setFrameIndex((i) => Math.min(Math.max(0, kmeansFrames - 1), i + 1))}
              disabled={frameIndex >= kmeansFrames - 1}
              aria-label="Next K-means frame"
              title="Next frame"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="h-8 rounded-lg border border-white/10 bg-white/[0.035] px-2 text-[10.5px] font-medium text-muted transition-colors hover:text-ink"
              onClick={() => {
                setStepMode(false);
                setFrameIndex(0);
              }}
            >
              Exit step
            </button>
          </>
        ) : (
          <button
            type="button"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.035] px-2.5 text-[10.5px] font-medium text-muted transition-colors hover:border-accent/35 hover:text-ink"
            onClick={() => {
              setStepMode(true);
              setPlaying(false);
              setFrameIndex(0);
            }}
            title="Advance K-means one assignment or centroid update at a time"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            Step mode
          </button>
        )}
      </div>
    ) : null;

  const gridCols = leftOpen
    ? rightOpen
      ? 'xl:grid-cols-[292px_minmax(0,1fr)_362px]'
      : 'xl:grid-cols-[292px_minmax(0,1fr)]'
    : rightOpen
      ? 'xl:grid-cols-[minmax(0,1fr)_362px]'
      : 'xl:grid-cols-1';

  return (
    <div className="mx-auto max-w-[1600px] px-3 py-5 sm:px-5 lg:px-6 lg:py-7">
      {/* Header */}
      <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
            <Link to="/library" className="transition-colors hover:text-ink">
              Library
            </Link>
            <span aria-hidden="true">/</span>
            <Link to={`/library?category=${meta.category}`} className="transition-colors hover:text-ink">
              {categoryLabel(meta.category)}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-slate-300">{meta.title}</span>
          </nav>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-accent/20 bg-accent/[0.08] text-accent">
              <SimIcon name={meta.icon} className="h-4 w-4" />
            </span>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{displayTitle}</h1>
            {state?.title && state.title !== meta.title ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-violet/25 bg-violet/10 px-2 py-0.5 text-[10px] font-semibold text-violet">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {restored ? 'Notebook configuration' : 'Studio configuration'}
              </span>
            ) : null}
          </div>
          <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-muted">{displayDescription}</p>
          {caveats.length > 0 ? (
            <div className="mt-3 flex max-w-3xl items-start gap-2 rounded-xl border border-warning/20 bg-warning/[0.06] px-3 py-2 text-[11.5px] leading-snug text-amber-200/90">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <ul className="space-y-1">
                {caveats.slice(0, 3).map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>

      {/* Workspace toolbar */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={cn('btn-secondary px-3 py-1.5 text-[11.5px]', !leftOpen && 'opacity-70')}
          onClick={() => setLeftOpen((v) => !v)}
          aria-pressed={leftOpen}
          aria-controls="lab-controls"
        >
          <PanelLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {leftOpen ? 'Hide controls' : 'Show controls'}
        </button>
        <button
          type="button"
          className={cn('btn-secondary px-3 py-1.5 text-[11.5px]', !rightOpen && 'opacity-70')}
          onClick={() => setRightOpen((v) => !v)}
          aria-pressed={rightOpen}
          aria-controls="lab-copilot"
        >
          <PanelRight className="h-3.5 w-3.5" aria-hidden="true" />
          {rightOpen ? 'Hide Copilot' : 'Show Copilot'}
        </button>
        <span className="mx-1 hidden h-5 w-px bg-white/10 sm:block" aria-hidden="true" />
        <span className="hidden rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10.5px] text-muted sm:inline-flex">{categoryLabel(meta.category)}</span>
        <span className="hidden rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10.5px] text-muted md:inline-flex">{DIFFICULTY_LABELS[meta.difficulty]}</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label htmlFor="lab-level" className="sr-only">
            Copilot explanation level
          </label>
          <select
            id="lab-level"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as Difficulty)}
            className="h-8 cursor-pointer rounded-lg border border-white/10 bg-white/[0.035] px-2 text-[11px] text-slate-200 focus:border-accent/60 focus:outline-none"
            title="Copilot explanation level"
          >
            {ALL_DIFFICULTIES.map((d) => (
              <option key={d} value={d} className="bg-[#0b1322]">
                Copilot level: {DIFFICULTY_LABELS[d]}
              </option>
            ))}
          </select>
          <button type="button" className="btn-secondary px-3 py-1.5 text-[11.5px]" onClick={goCompare}>
            <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
            Compare
          </button>
          <button type="button" className="btn-primary px-3 py-1.5 text-[11.5px]" onClick={() => setSaveOpen(true)}>
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save to notebook
          </button>
        </div>
      </div>

      {/* Three-panel workspace */}
      <div className={cn('grid grid-cols-1 gap-4', gridCols)}>
        {leftOpen ? (
          <aside id="lab-controls" className="order-2 min-w-0 xl:order-none" aria-label="Experiment controls">
            <div className="panel flex flex-col overflow-hidden xl:sticky xl:top-[5.1rem] xl:max-h-[calc(100vh-6.2rem)]">
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                <ParameterPanel meta={meta} params={params} onChange={handleParamsChange} />
              </div>
            </div>
          </aside>
        ) : null}

        <section className="order-1 min-w-0 space-y-4 xl:order-none" aria-label="Simulation and measurements">
          {result ? (
            <>
              <SimulationStage
                meta={meta}
                params={params}
                result={result}
                playing={playing}
                onTogglePlay={togglePlay}
                onRestart={restart}
                speed={speed}
                onSpeedChange={setSpeed}
                resetToken={resetToken}
                frameOverride={stepMode ? frameIndex : null}
                extraControls={stepControls}
              />

              <section className="panel p-4" aria-labelledby="measurements-title">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 id="measurements-title" className="font-display text-sm font-semibold text-ink">
                      Live measurements
                    </h2>
                    <p className="mt-0.5 text-[11px] text-muted">Computed by the mathematical engine for the current parameters — these values are what the Copilot is given.</p>
                  </div>
                  <span className="rounded-full border border-success/20 bg-success/[0.07] px-2.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-success">Verified calculation</span>
                </div>
                <dl className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
                  {result.measurements.map((m) => {
                    const tone = m.tone ?? 'neutral';
                    return (
                      <div key={m.label} className="rounded-xl border border-white/[0.06] bg-white/[0.022] px-3 py-2.5">
                        <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted/85">
                          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', toneDot[tone])} aria-hidden="true" />
                          <span className="truncate">{m.label}</span>
                        </dt>
                        <dd className={cn('mt-1 break-words font-mono text-[17px] font-semibold leading-tight', toneText[tone])}>
                          {m.value}
                          {m.unit ? <span className="ml-1.5 text-[10.5px] font-normal text-muted">{m.unit}</span> : null}
                        </dd>
                        {m.hint ? <p className="mt-1 text-[10px] leading-snug text-muted/65">{m.hint}</p> : null}
                      </div>
                    );
                  })}
                </dl>
              </section>

              {result.graphs.length > 0 ? (
                <section aria-labelledby="graphs-title">
                  <div className="mb-2.5 flex items-baseline justify-between gap-2 px-1">
                    <h2 id="graphs-title" className="font-display text-sm font-semibold text-ink">
                      Graphs &amp; data
                    </h2>
                    <span className="text-[10.5px] text-muted">Hover or focus a chart to inspect values</span>
                  </div>
                  <ResultCharts graphs={result.graphs} />
                </section>
              ) : null}
            </>
          ) : (
            <div className="panel flex flex-col items-center justify-center px-6 py-16 text-center" role="alert">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-warning/25 bg-warning/10 text-warning">
                <TriangleAlert className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 font-display text-xl font-semibold text-ink">These parameters cannot be simulated yet</h2>
              <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-muted">{computed.error}</p>
              <button type="button" className="btn-primary mt-5" onClick={() => handleParamsChange({ ...meta.defaultParams })}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Restore default parameters
              </button>
            </div>
          )}
        </section>

        {rightOpen ? (
          <aside id="lab-copilot" className="order-3 min-w-0 xl:order-none" aria-label="AI Copilot">
            <div className="panel flex flex-col overflow-hidden xl:sticky xl:top-[5.1rem] xl:max-h-[calc(100vh-6.2rem)]">
              {result ? (
                <Copilot
                  meta={meta}
                  params={params}
                  result={result}
                  difficulty={difficulty}
                  learningObjectives={initial.objectives}
                  predictionQuestion={initial.predictionQuestion}
                  onReflection={(reply, question, configuration, observed, mode) => {
                    flush();
                    commit((draft) => {
                      const saved = [...draft.runs].reverse().find((run) => paramsEqual(run.params, configuration));
                      const run = saved ?? captureRun(meta, configuration, observed);
                      return { ...draft, updatedAt: run.capturedAt > draft.updatedAt ? run.capturedAt : new Date().toISOString(),
                        runs: saved ? draft.runs : [...draft.runs, run],
                        explanations: [...draft.explanations, { id: notebookId(), at: new Date().toISOString(), question, answer: reply.answer, uncertainty: reply.uncertainty, mode, runId: run.id }] };
                    });
                  }}
                  className="min-h-0 flex-1"
                />
              ) : (
                <div className="p-5 text-sm leading-relaxed text-muted">
                  <h2 className="font-display text-base font-semibold text-ink">AI Copilot</h2>
                  <p className="mt-2">The Copilot becomes available once the parameters form a valid experiment. Fix the control panel or restore defaults.</p>
                </div>
              )}
            </div>
          </aside>
        ) : null}
      </div>

      {/* Learning cycle */}
      <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-muted">
        <Link to="/experiments" className="text-accent">My Experiments</Link>
        <span role="status">{status}</span>
        {status.startsWith('Not saved') ? <button type="button" className="btn-secondary" onClick={() => flush()}>Retry save</button> : null}
      </div>
      {result ? (
        <div className="mt-5">
          <LearningCycle
            meta={meta}
            result={result}
            learningObjectives={initial.objectives}
            predictionQuestion={initial.predictionQuestion}
            onRun={runFromCycle}
            challenge={entry.assignedChallenge}
            progress={progress}
            onProgress={(next: NotebookProgress) => setProgress(next)}
            onRepeat={() => {
              if (!flush()) return;
              navigate(`/lab/${meta.id}`, { state: { ...state, savedId: undefined, params, difficulty, title: entry.title, prompt: entry.prompt } });
            }}
          />
        </div>
      ) : null}

      <SaveDialog
        open={saveOpen}
        initialName={entry.title}
        simulationTitle={meta.title}
        updating={Boolean(restored || entry.runs.length)}
        onClose={() => setSaveOpen(false)}
        onSave={handleSave}
      />

      {toast ? (
        <div className="fixed bottom-5 left-1/2 z-[110] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl border border-success/25 bg-[#0c1a1c]/95 px-4 py-3 text-[12.5px] text-slate-100 shadow-2xl backdrop-blur" role="status" aria-live="polite">
          <CircleCheck className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
          <span className="min-w-0 flex-1">{toast}</span>
          <Link to="/experiments" className="shrink-0 font-semibold text-accent hover:text-[#67e8f9]" onClick={() => setToast(null)}>
            View saved
          </Link>
        </div>
      ) : null}
    </div>
  );
}
