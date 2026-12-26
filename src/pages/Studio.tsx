import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Check,
  CircleAlert,
  CircleCheck,
  Clock,
  Image as ImageIcon,
  Lightbulb,
  LoaderCircle,
  RotateCcw,
  ScanLine,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ALL_DIFFICULTIES, CATEGORIES, DIFFICULTY_LABELS, getSimulation, simulations } from '../simulations/registry';
import type { AiMode, Difficulty, ExperimentConfig, ImageAnalysisConfig, ParameterValues } from '../simulations/types';
import { SimIcon } from '../components/icons';
import { ModeBadge } from '../components/ModeBadge';
import { ApiError, analyzeTextbookImage, generateExperiment } from '../lib/api';
import { useAiStatus } from '../lib/aiStatus';
import { formatParamValue } from '../lib/validation';
import {
  addRecentGeneration,
  clearRecentGenerations,
  loadRecentGenerations,
  type RecentGeneration,
} from '../lib/storage';
import { cn, formatDateTime, truncate } from '../lib/format';

const EXAMPLE_PROMPTS = [
  'Simulate a pendulum on Earth and the Moon.',
  'Show constructive and destructive wave interference.',
  'Visualise how a matrix rotates a two-dimensional object.',
  'Demonstrate gradient descent with different learning rates.',
  'Explain how K-means clustering works.',
  'Compare two oscillating systems.',
];

const SUBJECT_OPTIONS = [{ value: 'any', label: 'Any subject' }, ...CATEGORIES.map((c) => ({ value: c.id, label: c.label }))];
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

interface UploadedImage {
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  base64: string;
}

type GeneratedState = {
  mode: AiMode;
  config: ExperimentConfig;
  warning?: string;
  isImage: boolean;
  imageName?: string;
  promptLabel: string;
};

type RequestAction =
  | { type: 'text'; prompt: string; subject: string; difficulty: Difficulty }
  | { type: 'image'; base64: string; mimeType: string; note?: string; imageName: string; promptLabel: string };

export default function Studio() {
  const navigate = useNavigate();
  const { status } = useAiStatus();
  const [prompt, setPrompt] = useState('');
  const [subject, setSubject] = useState('any');
  const [difficulty, setDifficulty] = useState<Difficulty>('intermediate');
  const [image, setImage] = useState<UploadedImage | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<GeneratedState | null>(null);
  const [recent, setRecent] = useState<RecentGeneration[]>(() => loadRecentGenerations());
  const [correction, setCorrection] = useState('');
  const [reanalyzing, setReanalyzing] = useState(false);
  const lastActionRef = useRef<RequestAction | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const promptRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setRecent(loadRecentGenerations());
  }, []);

  const launch = useCallback(
    (config: ExperimentConfig, originalPrompt: string) => {
      if (config.status !== 'supported' || !config.simulationId) return;
      navigate(`/lab/${config.simulationId}`, {
        state: {
          params: config.parameters,
          prompt: originalPrompt,
          difficulty: config.difficulty,
          title: config.title,
          description: config.description,
          learningObjectives: config.learningObjectives,
          predictionQuestion: config.predictionQuestion,
          caveats: [...(config.caveats ?? []), ...(config.notes ?? [])],
        },
      });
    },
    [navigate],
  );

  const runAction = useCallback(
    async (action: RequestAction) => {
      setLoading(true);
      setError(null);
      lastActionRef.current = action;
      try {
        if (action.type === 'text') {
          const res = await generateExperiment({
            prompt: action.prompt,
            subject: action.subject === 'any' ? undefined : action.subject,
            difficulty: action.difficulty,
          });
          setGenerated({
            mode: res.mode,
            config: res.config,
            warning: res.warning,
            isImage: false,
            promptLabel: action.prompt,
          });
          if (res.config.status === 'supported') {
            addRecentGeneration(action.prompt, res.config, res.mode);
            setRecent(loadRecentGenerations());
          }
        } else {
          const res = await analyzeTextbookImage({ imageBase64: action.base64, mimeType: action.mimeType, note: action.note });
          setGenerated({
            mode: res.mode,
            config: res.config,
            isImage: true,
            imageName: action.imageName,
            promptLabel: action.promptLabel,
          });
          if (res.config.status === 'supported' && res.config.simulationId) {
            addRecentGeneration(action.promptLabel, res.config, res.mode);
            setRecent(loadRecentGenerations());
          }
        }
        setCorrection('');
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Something went wrong while creating the experiment. Please try again.');
      } finally {
        setLoading(false);
        setReanalyzing(false);
      }
    },
    [],
  );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;
    const cleanPrompt = prompt.trim();
    if (image) {
      if (cleanPrompt.length > 0 && cleanPrompt.length < 3) {
        setError('If you add a note with the image, use at least a few words, or leave it empty.');
        return;
      }
      void runAction({
        type: 'image',
        base64: image.base64,
        mimeType: image.mimeType,
        note: cleanPrompt || undefined,
        imageName: image.name,
        promptLabel: cleanPrompt || `Textbook image: ${image.name}`,
      });
      return;
    }
    if (cleanPrompt.length < 3) {
      setError('Describe the experiment in a few words first — or pick one of the example prompts.');
      return;
    }
    if (cleanPrompt.length > 2000) {
      setError('The prompt is too long. Keep it under 2000 characters.');
      return;
    }
    void runAction({ type: 'text', prompt: cleanPrompt, subject, difficulty });
  };

  const retry = () => {
    const last = lastActionRef.current;
    if (!last || loading) return;
    void runAction(last);
  };

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    setImageError(null);
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setImageError('Unsupported image type. Upload a PNG, JPEG, WebP or GIF file.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setImageError(`That image is ${(file.size / (1024 * 1024)).toFixed(1)} MB. The limit is 4 MB — please upload a smaller file or crop the diagram.`);
      return;
    }
    if (file.size === 0) {
      setImageError('That file is empty. Choose another image.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setImageError('The image could not be read in this browser. Try another file.');
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
      if (!base64) {
        setImageError('The image could not be read. Try another file.');
        return;
      }
      setImage({ name: file.name, mimeType: file.type, size: file.size, dataUrl, base64 });
      setGenerated(null);
      setError(null);
    };
    reader.readAsDataURL(file);
  };

  const reanalyzeWithCorrection = () => {
    if (!image || !generated?.isImage || reanalyzing || loading) return;
    const note = correction.trim();
    if (note.length < 3) return;
    setReanalyzing(true);
    setError(null);
    void runAction({
      type: 'image',
      base64: image.base64,
      mimeType: image.mimeType,
      note,
      imageName: image.name,
      promptLabel: generated.promptLabel,
    });
  };

  const clearRecent = () => {
    clearRecentGenerations();
    setRecent([]);
  };

  const reusePrompt = (text: string) => {
    setPrompt(text);
    setGenerated(null);
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.setTimeout(() => promptRef.current?.focus(), 250);
  };

  const imageAnalysis = generated?.isImage ? (generated.config as ImageAnalysisConfig) : null;
  const matchedMeta = generated?.config.simulationId ? getSimulation(generated.config.simulationId) : undefined;

  return (
    <div className="mx-auto max-w-[1480px] px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div>
          <p className="eyebrow">AI Simulation Studio</p>
          <h1 className="mt-2 max-w-[18ch] font-display text-4xl font-semibold tracking-tight text-ink sm:text-5xl">Describe it. We’ll build the laboratory.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300">
            Write the experiment you want to run in plain language. The planner can only choose from the {simulations.length} implemented simulations in the registry, and every proposed parameter is validated on the server before it reaches the laboratory.
          </p>
        </div>
        <div className="glass flex shrink-0 items-center gap-3 px-3.5 py-3">
          <ModeBadge />
          <p className="max-w-[230px] text-[10.5px] leading-snug text-muted">
            {status.mode === 'live'
              ? `Live mode uses the configured Gemini model${status.model ? ` (${status.model})` : ''}.`
              : 'Demo Mode uses deterministic prompt matching and locally authored explanations. It is never presented as live AI output.'}
          </p>
        </div>
      </div>

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.04fr_0.96fr]">
        {/* Input panel */}
        <form onSubmit={handleSubmit} className="panel flex min-w-0 flex-col p-5 sm:p-6" aria-label="Describe your experiment">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="studio-prompt" className="font-display text-sm font-semibold text-ink">
              What do you want to explore?
            </label>
            <span className="font-mono text-[10px] text-muted/60">{prompt.length}/2000</span>
          </div>
          <textarea
            id="studio-prompt"
            ref={promptRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value.slice(0, 2000))}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            rows={5}
            maxLength={2000}
            placeholder="e.g. Simulate a pendulum on Earth and the Moon, or show how gradient descent behaves when the learning rate is too large…"
            className="field mt-2 min-h-[136px] resize-y text-[13.5px] leading-relaxed"
            aria-describedby="studio-prompt-help"
          />
          <p id="studio-prompt-help" className="mt-1.5 text-[10.5px] leading-snug text-muted/70">
            Be specific about the concept, any parameter values you want, and what you want to compare. {image ? 'With an image attached, this text becomes an optional note or correction.' : 'Press Ctrl/⌘ + Enter to generate.'}
          </p>

          <div className="mt-5">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted/70">Example prompts</p>
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLE_PROMPTS.map((example) => (
                <button
                  key={example}
                  type="button"
                  className={cn('chip text-left', prompt === example && 'chip-active')}
                  onClick={() => {
                    setPrompt(example);
                    promptRef.current?.focus();
                  }}
                >
                  {example}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <p id="subject-label" className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted/70">
                Subject guidance
              </p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="subject-label">
                {SUBJECT_OPTIONS.map((opt) => (
                  <button key={opt.value} type="button" className={cn('chip', subject === opt.value && 'chip-active')} aria-pressed={subject === opt.value} onClick={() => setSubject(opt.value)}>
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[10.5px] leading-snug text-muted/65">Guidance only. If the prompt clearly names a supported concept, that concept wins; the planner never silently swaps in an unrelated lab.</p>
            </div>
            <div>
              <p id="difficulty-label" className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted/70">
                Difficulty
              </p>
              <div className="grid grid-cols-3 gap-1.5" role="group" aria-labelledby="difficulty-label">
                {ALL_DIFFICULTIES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={cn(
                      'rounded-lg border px-2 py-2 text-center text-[11px] font-medium transition-colors',
                      difficulty === d ? 'border-accent/45 bg-accent/10 text-accent' : 'border-white/[0.08] bg-white/[0.025] text-muted hover:border-white/15 hover:text-ink',
                    )}
                    aria-pressed={difficulty === d}
                    onClick={() => setDifficulty(d)}
                  >
                    {DIFFICULTY_LABELS[d]}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[10.5px] leading-snug text-muted/65">Sets the explanation depth for objectives, the laboratory Copilot, and the learning cycle.</p>
            </div>
          </div>

          {/* Textbook image */}
          <div className="mt-5 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
                  <ImageIcon className="h-4 w-4 text-accent" aria-hidden="true" />
                  Textbook image <span className="font-normal text-muted">(optional)</span>
                </p>
                <p className="mt-1 max-w-lg text-[11px] leading-relaxed text-muted">
                  Upload a textbook diagram, handwritten equation or scientific illustration. In Live AI mode the image is sent to the configured AI provider for analysis; SimuVerse AI does not store the image.
                </p>
              </div>
              <input ref={fileInputRef} type="file" accept={ALLOWED_IMAGE_TYPES.join(',')} className="sr-only" onChange={handleFile} aria-label="Upload textbook image" />
              <button type="button" className="btn-secondary shrink-0 px-3 py-2 text-[11.5px]" onClick={() => fileInputRef.current?.click()}>
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {image ? 'Replace image' : 'Upload image'}
              </button>
            </div>

            {image ? (
              <div className="mt-3 flex flex-col gap-3 rounded-xl border border-white/[0.07] bg-[#0a1220]/70 p-3 sm:flex-row sm:items-center">
                <img src={image.dataUrl} alt={`Uploaded textbook image: ${image.name}`} className="h-24 w-full rounded-lg border border-white/10 bg-white/[0.02] object-contain sm:w-36" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-medium text-slate-200">{image.name}</p>
                  <p className="mt-0.5 font-mono text-[10.5px] text-muted">
                    {image.mimeType.replace('image/', '').toUpperCase()} · {(image.size / 1024).toFixed(0)} KB
                  </p>
                  <p className="mt-1.5 text-[10.5px] leading-snug text-muted/70">Not stored permanently. Remove it before generating if you change your mind.</p>
                </div>
                <button
                  type="button"
                  className="btn-icon h-8 w-8 shrink-0"
                  onClick={() => {
                    setImage(null);
                    setImageError(null);
                    setCorrection('');
                    if (generated?.isImage) setGenerated(null);
                  }}
                  aria-label="Remove uploaded image"
                  title="Remove image"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}
            {image && status.mode !== 'live' ? (
              <p className="mt-2.5 flex items-start gap-2 rounded-lg border border-warning/20 bg-warning/[0.06] px-3 py-2 text-[11px] leading-snug text-amber-200/90">
                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Image analysis requires Live AI mode and a server-side API key. Generating with this image in Demo Mode will explain what is missing rather than invent an interpretation. You can still describe the experiment in words.</span>
              </p>
            ) : null}
            {imageError ? (
              <p className="mt-2.5 flex items-start gap-2 rounded-lg border border-rose-400/25 bg-rose-500/[0.08] px-3 py-2 text-[11px] leading-snug text-rose-200" role="alert">
                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{imageError}</span>
              </p>
            ) : null}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-white/[0.06] pt-5">
            <button type="submit" className="btn-primary px-5 py-3 text-[13px]" disabled={loading || (!prompt.trim() && !image)}>
              {loading ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
              {loading ? (image ? 'Analysing image…' : 'Designing experiment…') : image ? 'Analyse image & build experiment' : 'Generate Experiment'}
            </button>
            <button
              type="button"
              className="btn-ghost px-3 py-2 text-[12px]"
              onClick={() => {
                setPrompt('');
                setImage(null);
                setImageError(null);
                setGenerated(null);
                setError(null);
                setCorrection('');
                lastActionRef.current = null;
              }}
              disabled={loading}
            >
              Clear
            </button>
            <span className="text-[10.5px] leading-snug text-muted/65">Only implemented simulations can be returned. Parameters are validated before launch.</span>
          </div>
        </form>

        {/* Output panel */}
        <section className="panel flex min-w-0 flex-col overflow-hidden" aria-label="Generated experiment" aria-live="polite">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/10 text-accent">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <h2 className="font-display text-sm font-semibold text-ink">Experiment proposal</h2>
            </div>
            {generated ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold',
                  generated.mode === 'live' ? 'border-success/30 bg-success/10 text-success' : 'border-warning/25 bg-warning/10 text-amber-300',
                )}
              >
                <span className={cn('h-1.5 w-1.5 rounded-full', generated.mode === 'live' ? 'bg-success' : 'bg-warning')} aria-hidden="true" />
                {generated.mode === 'live' ? 'Live AI result' : 'Offline Demo Mode result'}
              </span>
            ) : null}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
            {loading ? (
              <div className="flex h-full min-h-[360px] flex-col justify-center" role="status">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
                    <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-display text-base font-semibold text-ink">{image ? 'Reading the diagram…' : 'Designing your experiment…'}</p>
                    <p className="mt-0.5 text-[11.5px] text-muted">{image ? 'Identifying the concept, extracting visible maths and matching a real lab.' : 'Matching an implemented simulation, extracting parameters and validating them.'}</p>
                  </div>
                </div>
                <div className="mt-6 space-y-3" aria-hidden="true">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-white/[0.06]" />
                  <div className="h-3 w-full animate-pulse rounded bg-white/[0.045]" />
                  <div className="h-3 w-5/6 animate-pulse rounded bg-white/[0.045]" />
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="h-14 animate-pulse rounded-xl bg-white/[0.04]" />
                    <div className="h-14 animate-pulse rounded-xl bg-white/[0.04]" />
                  </div>
                </div>
                <p className="mt-6 text-[11px] leading-relaxed text-muted/70">The proposal is checked on the server against the registry schema before you see it. Nothing is launched until you choose to open it.</p>
              </div>
            ) : error ? (
              <div className="flex h-full min-h-[360px] flex-col items-center justify-center text-center" role="alert">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-400/25 bg-rose-500/10 text-rose-300">
                  <CircleAlert className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 font-display text-lg font-semibold text-ink">We couldn’t build that experiment</h3>
                <p className="mt-2 max-w-md text-[12.5px] leading-relaxed text-muted">{error}</p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {lastActionRef.current ? (
                    <button type="button" className="btn-primary px-4 py-2 text-[12px]" onClick={retry}>
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Try again
                    </button>
                  ) : null}
                  {image ? (
                    <button
                      type="button"
                      className="btn-secondary px-4 py-2 text-[12px]"
                      onClick={() => {
                        setImage(null);
                        setError(null);
                        if (prompt.trim()) {
                          void runAction({ type: 'text', prompt: prompt.trim(), subject, difficulty });
                        }
                      }}
                      disabled={!prompt.trim()}
                    >
                      Remove image &amp; use the text instead
                    </button>
                  ) : null}
                </div>
                {image && !prompt.trim() ? <p className="mt-3 text-[10.5px] text-muted/65">Add a short text description first if you want to continue without the image.</p> : null}
              </div>
            ) : generated ? (
              <div>
                {/* Mode warning */}
                {generated.warning ? (
                  <p className="mb-4 flex items-start gap-2 rounded-xl border border-warning/25 bg-warning/[0.07] px-3.5 py-2.5 text-[11.5px] leading-snug text-amber-200/90">
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{generated.warning}</span>
                  </p>
                ) : null}
                {generated.mode === 'demo' && !generated.warning ? (
                  <p className="mb-4 flex items-start gap-2 rounded-xl border border-warning/20 bg-warning/[0.05] px-3.5 py-2.5 text-[11.5px] leading-snug text-amber-200/80">
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>This is a deterministic offline mapping, not a live model response. Keyword rules choose the laboratory and extract parameters; the simulation itself is still fully functional.</span>
                  </p>
                ) : null}

                {/* Image confirmation block */}
                {imageAnalysis ? (
                  <div className="mb-5 rounded-2xl border border-violet/25 bg-violet/[0.06] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-violet">Confirm extracted information</p>
                        <h3 className="mt-1 font-display text-lg font-semibold text-ink">{imageAnalysis.concept}</h3>
                      </div>
                      <span
                        className={cn(
                          'rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                          imageAnalysis.confidence === 'high'
                            ? 'border-success/30 bg-success/10 text-success'
                            : imageAnalysis.confidence === 'medium'
                              ? 'border-accent/25 bg-accent/10 text-accent'
                              : 'border-warning/25 bg-warning/10 text-amber-300',
                        )}
                      >
                        {imageAnalysis.confidence} confidence
                      </span>
                    </div>
                    <p className="mt-2.5 whitespace-pre-wrap text-[12.5px] leading-relaxed text-slate-200">{imageAnalysis.extractedInfo}</p>
                    {generated.imageName ? <p className="mt-2 font-mono text-[10px] text-muted/60">Source: {generated.imageName} · {generated.promptLabel}</p> : null}
                    <div className="mt-3">
                      <label htmlFor="image-correction" className="mb-1.5 block text-[11px] font-medium text-slate-300">
                        Something misread? Add a correction or extra context, then re-analyse.
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          id="image-correction"
                          type="text"
                          value={correction}
                          onChange={(e) => setCorrection(e.target.value)}
                          maxLength={500}
                          placeholder="e.g. The angle is 30°, not 90°. Focus on the wave diagram on the right."
                          className="field min-w-0 flex-1 py-2 text-[12px]"
                        />
                        <button type="button" className="btn-secondary shrink-0 px-3 py-2 text-[11.5px]" onClick={reanalyzeWithCorrection} disabled={reanalyzing || correction.trim().length < 3}>
                          {reanalyzing ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />}
                          Re-analyse
                        </button>
                      </div>
                    </div>
                    {imageAnalysis.caveats.length > 0 ? (
                      <ul className="mt-3 space-y-1.5 border-t border-white/[0.08] pt-3">
                        {imageAnalysis.caveats.map((c) => (
                          <li key={c} className="flex gap-2 text-[11px] leading-snug text-amber-200/85">
                            <Lightbulb className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{c}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}

                {generated.config.status === 'supported' && matchedMeta ? (
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
                        <SimIcon name={matchedMeta.icon} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-muted/70">{matchedMeta.id}</p>
                        <h3 className="font-display text-xl font-semibold leading-tight text-ink">{generated.config.title}</h3>
                      </div>
                    </div>
                    <p className="mt-3 text-[13px] leading-relaxed text-slate-300">{generated.config.description}</p>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10.5px] text-muted">
                        {matchedMeta.title}
                      </span>
                      <span className="rounded-full border border-accent/25 bg-accent/[0.07] px-2.5 py-1 text-[10.5px] text-accent">
                        {DIFFICULTY_LABELS[generated.config.difficulty]}
                      </span>
                      <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10.5px] text-muted">
                        {generated.config.learningObjectives.length} learning objective{generated.config.learningObjectives.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="mt-5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted/70">Validated parameters</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {matchedMeta.parameters
                          .filter((spec) => (!spec.visibleWhen || spec.visibleWhen(generated.config.parameters)) && spec.kind !== 'text')
                          .map((spec) => (
                            <div key={spec.key} className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5">
                              <p className="text-[9.5px] uppercase tracking-wide text-muted/65">{spec.label}</p>
                              <p className="mt-0.5 font-mono text-[12px] font-semibold text-ink">
                                {formatParamValue(spec, generated.config.parameters[spec.key])}
                                {spec.unit ? <span className="ml-1 text-[10px] font-normal text-muted">{spec.unit}</span> : null}
                              </p>
                            </div>
                          ))}
                      </div>
                    </div>

                    <div className="mt-5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted/70">Learning objectives</p>
                      <ul className="mt-2 space-y-1.5">
                        {generated.config.learningObjectives.map((objective) => (
                          <li key={objective} className="flex gap-2 text-[12.5px] leading-relaxed text-slate-300">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                            <span>{objective}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-4 rounded-xl border border-violet/20 bg-violet/[0.07] px-3.5 py-3">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-violet">Prediction question</p>
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-200">{generated.config.predictionQuestion}</p>
                    </div>

                    {(generated.config.caveats?.length ?? 0) > 0 ? (
                      <div className="mt-4 rounded-xl border border-warning/20 bg-warning/[0.05] px-3.5 py-3">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-300/90">Caveats to know</p>
                        <ul className="mt-2 space-y-1.5">
                          {generated.config.caveats!.map((c) => (
                            <li key={c} className="text-[11.5px] leading-relaxed text-amber-200/80">
                              • {c}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-white/[0.06] pt-5">
                      <button type="button" className="btn-primary px-5 py-2.5 text-[13px]" onClick={() => launch(generated.config, generated.isImage ? '' : generated.promptLabel)}>
                        {generated.isImage ? 'Confirm & open laboratory' : 'Open in Laboratory'}
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button type="button" className="btn-secondary px-4 py-2.5 text-[12px]" onClick={() => setGenerated(null)}>
                        Start over
                      </button>
                      {generated.isImage ? <span className="text-[10.5px] text-muted/70">Check the extracted information and parameters above before confirming.</span> : null}
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-warning/25 bg-warning/10 text-warning">
                        <Lightbulb className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-warning/80">Status · unsupported</p>
                        <h3 className="mt-1 font-display text-xl font-semibold leading-snug text-ink">{generated.config.title}</h3>
                      </div>
                    </div>
                    <p className="mt-3 text-[13px] leading-relaxed text-slate-300">{generated.config.description}</p>
                    {generated.config.caveats && generated.config.caveats.length > 0 ? (
                      <ul className="mt-3 space-y-1.5">
                        {generated.config.caveats.map((c) => (
                          <li key={c} className="text-[11.5px] leading-relaxed text-amber-200/80">
                            • {c}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
                      No substitute experiment was loaded. These are the genuinely related laboratories that are actually implemented:
                    </p>
                    <div className="mt-3 space-y-2">
                      {(generated.config.suggestions ?? []).map((suggestion) => {
                        const sim = getSimulation(suggestion.simulationId);
                        if (!sim) return null;
                        return (
                          <div key={suggestion.simulationId} className="flex flex-col justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3 sm:flex-row sm:items-center">
                            <div className="flex min-w-0 items-start gap-2.5">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-accent/15 bg-accent/[0.06] text-accent">
                                <SimIcon name={sim.icon} className="h-3.5 w-3.5" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-[12.5px] font-semibold text-ink">{sim.title}</p>
                                <p className="mt-0.5 text-[11px] leading-snug text-muted">{suggestion.reason}</p>
                              </div>
                            </div>
                            <Link to={`/lab/${sim.id}`} className="btn-secondary shrink-0 px-3 py-1.5 text-[11px]">
                              Open this lab
                              <ArrowRight className="h-3 w-3" aria-hidden="true" />
                            </Link>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <button type="button" className="btn-secondary px-4 py-2 text-[12px]" onClick={() => { setPrompt(''); promptRef.current?.focus(); }}>
                        Describe a different experiment
                      </button>
                      <Link to="/library" className="btn-ghost px-4 py-2 text-[12px]">
                        Browse all simulations
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-full min-h-[360px] flex-col">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-accent">
                    <ScanLine className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-semibold text-ink">Your experiment proposal will appear here</h3>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
                      Nothing is hidden: here is the exact pipeline a prompt goes through before you land in a laboratory.
                    </p>
                  </div>
                </div>
                <ol className="mt-6 space-y-3">
                  {[
                    ['Identify the concept', 'The prompt (and image, in Live mode) is interpreted as a scientific idea.'],
                    ['Choose an implemented simulation', 'Only ids from the seven-lab registry are accepted. If none fits, the result is honestly marked unsupported.'],
                    ['Extract & validate parameters', 'Numbers, units and options are coerced and checked against ranges on the server. Invalid values are repaired with a visible caveat.'],
                    ['Return a configuration', 'The client receives a validated configuration with objectives, a prediction question and caveats.'],
                    ['Open the laboratory', 'You can still change every parameter. The deterministic engine computes all results.'],
                  ].map(([title, body], index) => (
                    <li key={title} className="flex gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-accent/20 bg-accent/[0.06] font-mono text-[10px] text-accent">{index + 1}</span>
                      <div>
                        <p className="text-[12.5px] font-semibold text-slate-200">{title}</p>
                        <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{body}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="mt-auto rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3 text-[11px] leading-relaxed text-muted">
                  <span className="font-semibold text-slate-300">Try one of the six example prompts.</span> They cover pendulums, wave interference, matrices, gradient descent, K-means and comparing oscillations. The last one loads a single pendulum with a note pointing to Compare mode.
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Recently generated */}
      {recent.length > 0 ? (
        <section className="mt-10" aria-labelledby="recent-title">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Recently generated</p>
              <h2 id="recent-title" className="mt-1.5 font-display text-2xl font-semibold text-ink">
                Pick up where you left off.
              </h2>
              <p className="mt-1 text-[12px] text-muted">Stored only in this browser. Opening one loads its configuration into the laboratory; you can then adjust everything.</p>
            </div>
            <button type="button" className="btn-ghost px-3 py-1.5 text-[11.5px]" onClick={clearRecent}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear history
            </button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {recent.slice(0, 6).map((item) => {
              const sim = getSimulation(item.config.simulationId);
              if (!sim) return null;
              return (
                <article key={item.id} className="group flex flex-col rounded-2xl border border-white/[0.07] bg-card/60 p-4 transition-colors hover:border-accent/25 hover:bg-card">
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[11px] font-semibold text-accent">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/10">
                        <SimIcon name={sim.icon} className="h-3.5 w-3.5" />
                      </span>
                      {sim.title}
                    </span>
                    <span
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide',
                        item.mode === 'live' ? 'border-success/25 bg-success/10 text-success' : 'border-warning/25 bg-warning/10 text-amber-300',
                      )}
                    >
                      {item.mode === 'live' ? 'Live AI' : 'Demo matcher'}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-base font-semibold leading-snug text-ink">{item.config.title}</h3>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">“{truncate(item.prompt, 130)}”</p>
                  <div className="mt-3 flex items-center gap-1.5 text-[10px] text-muted/60">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {formatDateTime(item.createdAt)}
                  </div>
                  <div className="mt-4 flex items-center gap-2 border-t border-white/[0.06] pt-3">
                    <button type="button" className="btn-primary flex-1 px-3 py-1.5 text-[11.5px]" onClick={() => launch(item.config, item.prompt)}>
                      Open in lab
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button type="button" className="btn-secondary px-3 py-1.5 text-[11px]" onClick={() => reusePrompt(item.prompt)}>
                      Reuse prompt
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="mt-10 rounded-2xl border border-dashed border-white/[0.08] bg-white/[0.015] px-5 py-6">
          <div className="flex flex-wrap items-center gap-3">
            <BookOpen className="h-4 w-4 text-muted" aria-hidden="true" />
            <p className="text-[12px] leading-relaxed text-muted">
              <span className="font-semibold text-slate-300">Recently generated experiments will appear here.</span> They are kept in local storage on this device so you can reopen a configuration without an account. Saved experiments live under “My Experiments”.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
