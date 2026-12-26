import { z } from 'zod';
import { categoryLabel, getSimulation, type RegisteredSimulation } from '../simulations/registry';
import type { GraphSpec, ParameterValues, SimulationResult } from '../simulations/types';
import { paramsEqual } from './validation';

const KEY = 'simuverse:notebook:v1';
const LEGACY = 'simuverse:saved:v1';
const timestamp = z.string().datetime();
const id = z.string().regex(/^[\w-]{1,100}$/);
const difficulty = z.enum(['beginner', 'intermediate', 'advanced']);
const params = z.record(z.union([z.number().finite(), z.string()]));
const stage = z.number().int().min(0).max(4);
const progress = z.object({ stage, unlocked: stage, prediction: z.string().max(1200), observation: z.string().max(2000), reflection: z.string().max(4000), completed: z.boolean(), evaluation: z.enum(['supported', 'not-supported', 'inconclusive', '']).default(''), challengeOutcome: z.string().max(2000).default('') }).refine((p) => p.stage <= p.unlocked && (!p.completed || p.unlocked === 4));
export type NotebookProgress = z.infer<typeof progress>;
export const EMPTY_PROGRESS: NotebookProgress = { stage: 0, unlocked: 0, prediction: '', observation: '', reflection: '', completed: false, evaluation: '', challengeOutcome: '' };
const measurement = z.object({ label: z.string(), value: z.string(), unit: z.string().optional(), hint: z.string().optional(), tone: z.enum(['accent', 'violet', 'success', 'warning', 'neutral']).optional() });
const graph = z.object({ id: z.string(), title: z.string(), xLabel: z.string(), yLabel: z.string(), xUnit: z.string().optional(), yUnit: z.string().optional(), description: z.string().optional(), referenceX: z.number().finite().optional(), referenceLabel: z.string().optional(), yCap: z.number().finite().optional(), series: z.array(z.object({ name: z.string(), color: z.string().regex(/^#[0-9a-f]{3,8}$/i), dashed: z.boolean().optional(), points: z.array(z.tuple([z.number().finite(), z.number().finite().nullable()])).max(360) })) });
const run = z.object({ id, capturedAt: timestamp, params, summary: z.string(), measurements: z.array(measurement), graphs: z.array(graph), issues: z.array(z.string()).optional() });
const comparison = z.object({ id, a: run, b: run, headline: z.string(), bullets: z.array(z.string()) });
const reply = z.object({ id, at: timestamp, question: z.string(), answer: z.string(), mode: z.enum(['live', 'demo']), uncertainty: z.string().optional(), runId: id });
export type NotebookReply = z.infer<typeof reply>;
export type NotebookRun = z.infer<typeof run>;
export type NotebookComparison = z.infer<typeof comparison>;
export type NotebookGraph = z.infer<typeof graph>;
const record = z.object({
  id, title: z.string().min(1).max(120), simulationId: z.string(), subject: z.string(), model: z.string(), difficulty,
  createdAt: timestamp, updatedAt: timestamp, prompt: z.string().max(8000), overview: z.string(), objectives: z.array(z.string()), predictionQuestion: z.string(),
  assumptions: z.array(z.string()), formulas: z.array(z.object({ label: z.string(), latex: z.string(), note: z.string().optional() })),
  specs: z.array(z.object({ key: z.string(), label: z.string(), unit: z.string().optional() })),
  misconceptions: z.array(z.object({ myth: z.string(), truth: z.string() })), challenge: z.string(), assignedChallenge: z.string().optional(),
  initial: params, current: params, initialB: params.optional(), currentB: params.optional(), labels: z.tuple([z.string(), z.string()]).optional(),
  progress, notes: z.string().max(8000), runs: z.array(run), comparisons: z.array(comparison), explanations: z.array(reply),
  hypothesisRunId: id.optional(), observationRunId: id.optional(), evaluationRunId: id.optional(),
  configurations: z.array(z.object({ at: timestamp, a: params, b: params.optional() })),
});
export type NotebookEntry = z.infer<typeof record>;
export function nextNotebookChallenge(entry: NotebookEntry): string {
  if (entry.assignedChallenge) return entry.assignedChallenge;
  if (!entry.progress.prediction.trim()) return 'Write a testable prediction naming the parameter you will vary and the result you will measure.';
  if (!entry.progress.observation.trim()) return 'Record an engine measurement with its unit. Change only one parameter, and record the corresponding measurement from the new run.';
  if (!entry.progress.evaluation || entry.progress.evaluation === 'inconclusive') return 'Identify which measurement would distinguish competing predictions. Repeat the test with only one parameter changed.';
  return entry.challenge;
}
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;
const doc = z.object({ version: z.literal(1), skippedLegacy: z.number().int().nonnegative(), entries: z.array(z.unknown()) });
const legacy = z.object({ id, name: z.string().min(1).max(120), simulationId: z.string(), params, difficulty, createdAt: timestamp, updatedAt: timestamp, predictionQuestion: z.string().optional() });

const now = () => new Date().toISOString();
export function notebookId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

// Unlike the interactive form validator, historical configurations must be complete and already canonical.
export function exactParams(meta: RegisteredSimulation, input: ParameterValues): boolean {
  const parsed = meta.schema.safeParse(input);
  return parsed.success && Object.keys(input).length === meta.parameters.length && paramsEqual(input, parsed.data);
}

export function createNotebook(meta: RegisteredSimulation, initial: ParameterValues, options: {
  id?: string; title?: string; prompt?: string; overview?: string; difficulty?: NotebookEntry['difficulty']; objectives?: string[];
  predictionQuestion?: string; second?: ParameterValues; labels?: [string, string];
} = {}): NotebookEntry {
  if (!exactParams(meta, initial) || (options.second && (!meta.compare.enabled || !exactParams(meta, options.second)))) throw new Error('Notebook requires complete, valid configurations.');
  const at = now();
  return {
    id: options.id ?? notebookId(), title: options.title?.trim().slice(0, 120) || meta.title, simulationId: meta.id, model: meta.title,
    subject: meta.category, difficulty: options.difficulty ?? meta.difficulty, createdAt: at, updatedAt: at, prompt: options.prompt?.slice(0, 8000) ?? '',
    overview: options.overview || meta.learning.overview, objectives: [...(options.objectives ?? meta.learning.objectives)],
    predictionQuestion: options.predictionQuestion ?? meta.learning.predictionQuestion,
    assumptions: [...meta.learning.assumptions], formulas: meta.learning.formulas.map((f) => ({ ...f })),
    specs: meta.parameters.map(({ key, label, unit }) => ({ key, label, unit })),
    misconceptions: meta.learning.misconceptions.map((m) => ({ ...m })), challenge: meta.learning.challenge,
    initial: { ...initial }, current: { ...initial },
    ...(options.second ? { initialB: { ...options.second }, currentB: { ...options.second }, labels: options.labels ?? [meta.compare.aLabel, meta.compare.bLabel] } : {}),
    progress: { ...EMPTY_PROGRESS }, notes: '', runs: [], comparisons: [], explanations: [], configurations: [],
  };
}

export function captureRun(meta: RegisteredSimulation, configuration: ParameterValues, result: SimulationResult): NotebookRun {
  if (!result.valid || !exactParams(meta, configuration)) throw new Error('Cannot capture an invalid run.');
  return {
    id: notebookId(), capturedAt: now(), params: { ...configuration }, summary: result.summary,
    measurements: result.measurements.map((m) => ({ ...m })), ...(result.issues ? { issues: [...result.issues] } : {}),
    graphs: result.graphs.map(({ series, ...g }) => ({ ...g, series: series.map(({ data, ...s }) => {
      const count = Math.min(180, data.length);
      const points: NotebookGraph['series'][number]['points'] = [];
      for (let i = 0; i < count; i++) {
        const index = count === data.length ? i : Math.round(i * (data.length - 1) / (count - 1));
        const { x, y } = data[index];
        if (!Number.isFinite(x)) continue;
        const start = i === 0 || count === data.length ? index : Math.round((i - 1) * (data.length - 1) / (count - 1)) + 1;
        const gap = start < index ? data.slice(start, index).find((p) => Number.isFinite(p.x) && !Number.isFinite(p.y)) : undefined;
        if (gap) points.push([gap.x, null]);
        points.push([x, Number.isFinite(y) ? y : null]);
      }
      return { ...s, points };
    }) })),
  };
}

export function restoredGraphs(saved: NotebookRun): GraphSpec[] {
  return saved.graphs.map(({ series, ...g }) => ({ ...g, series: series.map(({ points, ...s }) => ({ ...s, data: points.map(([x, y]) => ({ x, y: y ?? NaN })) })) }));
}

export function comparisonGraphs(a: NotebookRun, b: NotebookRun): NotebookGraph[] {
  const colors = ['#22d3ee', '#c4b5fd', '#34d399', '#fb923c', '#f472b6', '#a3e635'];
  return a.graphs.flatMap((first) => {
    const second = b.graphs.find((g) => g.id === first.id && g.xLabel === first.xLabel && g.yLabel === first.yLabel &&
      g.xUnit === first.xUnit && g.yUnit === first.yUnit && g.yCap === first.yCap && g.series.length === first.series.length &&
      g.series.every((s, i) => s.name === first.series[i].name));
    if (!second) return [];
    const make = (s: NotebookGraph['series'][number], i: number, side: 'A' | 'B') => ({ ...s, name: `${side} · ${s.name}`, color: colors[(i * 2 + (side === 'A' ? 0 : 1)) % colors.length], dashed: side === 'B' });
    return [{ ...first, id: `pair-${first.id}`, title: `${first.title} (shared axes)`, referenceX: undefined, referenceLabel: undefined,
      series: [...first.series.map((s, i) => make(s, i, 'A')), ...second.series.map((s, i) => make(s, i, 'B'))] }];
  });
}

function usable(entry: NotebookEntry) {
  const meta = getSimulation(entry.simulationId);
  if (!meta || meta.category !== entry.subject) return false;
  const pair = entry.currentB !== undefined;
  if (pair !== Boolean(entry.initialB) || pair !== Boolean(entry.labels) || (pair && !meta.compare.enabled)) return false;
  if ((!pair && entry.comparisons.length) || (pair && entry.runs.length)) return false;
  const ids = new Set([...entry.runs, ...entry.comparisons.flatMap((p) => [p.a, p.b])].map((r) => r.id));
  if (![entry.hypothesisRunId, entry.observationRunId, entry.evaluationRunId, ...entry.explanations.map((r) => r.runId)].every((key) => !key || ids.has(key))) return false;
  const all = [entry.initial, entry.current, entry.initialB, entry.currentB, ...entry.runs.map((r) => r.params), ...entry.comparisons.flatMap((p) => [p.a.params, p.b.params]), ...entry.configurations.flatMap((c) => [c.a, c.b])];
  return entry.configurations.every((c) => Boolean(c.b) === pair) && all.every((p) => p === undefined || exactParams(meta, p));
}

function getStorage(port?: StoragePort) { return port ?? window.localStorage; }
function readDocument(storage: StoragePort): z.infer<typeof doc> {
  const raw = storage.getItem(KEY);
  if (raw !== null) return doc.parse(JSON.parse(raw));
  const old = storage.getItem(LEGACY);
  let entries: unknown[];
  try { entries = old === null ? [] : z.array(z.unknown()).parse(JSON.parse(old)); }
  catch { return { version: 1, entries: [], skippedLegacy: 1 }; }
  const migrated: NotebookEntry[] = [];
  for (const value of entries) {
    const r = legacy.safeParse(value);
    if (!r.success) continue;
    const m = getSimulation(r.data.simulationId);
    if (!m || !exactParams(m, r.data.params)) continue;
    migrated.push({ ...createNotebook(m, r.data.params, { id: r.data.id, title: r.data.name, difficulty: r.data.difficulty, predictionQuestion: r.data.predictionQuestion }), createdAt: r.data.createdAt, updatedAt: r.data.updatedAt });
  }
  return { version: 1, entries: migrated, skippedLegacy: entries.length - migrated.length };
}

export function readNotebook(port?: StoragePort): { entries: NotebookEntry[]; skipped: number; error?: string } {
  try {
    const data = readDocument(getStorage(port));
    const entries: NotebookEntry[] = [];
    const seen = new Set<string>();
    for (const value of data.entries) {
      const parsed = record.safeParse(value);
      if (parsed.success && usable(parsed.data) && !seen.has(parsed.data.id)) { entries.push(parsed.data); seen.add(parsed.data.id); }
    }
    return { entries, skipped: data.skippedLegacy + data.entries.length - entries.length };
  } catch {
    return { entries: [], skipped: 0, error: 'Notebook storage is unavailable or corrupt. Existing data has not been overwritten.' };
  }
}

export class NotebookConflict extends Error {}

function mutate(id: string, next?: NotebookEntry, port?: StoragePort, expected?: string) {
  const storage = getStorage(port);
  const data = readDocument(storage);
  const matches = (v: unknown) => v && typeof v === 'object' && 'id' in v && v.id === id;
  const previous = record.safeParse(data.entries.find(matches));
  if (next && expected !== undefined && (!previous.success || previous.data.updatedAt !== expected)) {
    throw new NotebookConflict('The record changed or was deleted in another view.');
  }
  if (next && previous.success) {
    const stored = previous.data;
    const isPrefix = (old: unknown[], updated: unknown[]) => old.every((value, i) => JSON.stringify(value) === JSON.stringify(updated[i]));
    if (!isPrefix(stored.runs, next.runs) || !isPrefix(stored.comparisons, next.comparisons) || !isPrefix(stored.configurations, next.configurations) ||
      (stored.hypothesisRunId && (stored.hypothesisRunId !== next.hypothesisRunId || stored.progress.prediction !== next.progress.prediction))) {
      throw new NotebookConflict('Cannot overwrite historical evidence.');
    }
  }
  const entries = data.entries.filter((v) => !matches(v));
  if (next) entries.push(next);
  storage.setItem(KEY, JSON.stringify({ ...data, entries }));
}

export function saveNotebook(entry: NotebookEntry, port?: StoragePort, expected?: string) {
  const parsed = record.parse(entry);
  if (!usable(parsed)) throw new Error('Invalid notebook configuration.');
  mutate(entry.id, parsed, port, expected);
}
export function removeNotebook(entryId: string, port?: StoragePort) { mutate(entryId, undefined, port); }
export function duplicateNotebook(entry: NotebookEntry): NotebookEntry {
  const at = now();
  return { ...record.parse(entry), id: notebookId(), title: `${entry.title.slice(0, 113)} (copy)`, createdAt: at, updatedAt: at };
}
export function notebookRoute(entry: NotebookEntry) {
  return `/${entry.currentB ? 'compare' : 'lab'}/${entry.simulationId}?notebook=${encodeURIComponent(entry.id)}`;
}
export function filterNotebook(entries: NotebookEntry[], options: { query?: string; subject?: string; simulation?: string; status?: string; sort?: 'createdAt' | 'updatedAt' }): NotebookEntry[] {
  const words = options.query?.trim().toLowerCase().split(/\s+/).filter(Boolean) ?? [];
  const sort = options.sort ?? 'updatedAt';
  return entries.filter((e) => {
    const text = [e.title, e.model, e.prompt, e.overview, categoryLabel(getSimulation(e.simulationId)!.category), ...e.objectives].join(' ').toLowerCase();
    return words.every((w) => text.includes(w)) && (!options.subject || e.subject === options.subject) && (!options.simulation || e.simulationId === options.simulation) && (!options.status || (e.progress.completed ? 'complete' : 'in-progress') === options.status);
  }).sort((a, b) => b[sort].localeCompare(a[sort]));
}

function scalar(value: string) {
  const s = value.trim().replace(/−/g, '-');
  if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+|(?=\.))(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(s)) return null;
  const n = Number(s.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}
const finite = (n: number) => Number.isFinite(n) ? n : null;
const ratioLabels = /^(?:Measured period|Small-angle period|Frequency|Initial energy|Orbital period|Semi-major axis|Eccentricity|Angular momentum|Wavelength [12]|Resultant amplitude|Beat frequency|Wave speed|Area scale|Rank|Learning rate η|Iterations run|Clusters k|Dataset size|Centroid updates|Final WCSS)$/;
export function comparisonDetails(entry: NotebookEntry, a: NotebookRun, b: NotebookRun) {
  const keys = entry.specs.map((s) => s.key);
  return {
    independent: keys.filter((k) => a.params[k] !== b.params[k]), controlled: keys.filter((k) => a.params[k] === b.params[k]),
    rows: a.measurements.map((ma) => {
      const mb = b.measurements.find((m) => m.label === ma.label && (m.unit ?? '') === (ma.unit ?? ''));
      const x = scalar(ma.value), y = mb ? scalar(mb.value) : null;
      const comparable = ma.label !== 'Phase difference' && !(ma.label === 'Final WCSS' && ['points', 'seed', 'distribution'].some((k) => a.params[k] !== b.params[k])) &&
        !(entry.simulationId === 'gradient_descent' && ma.label.startsWith('Final ') && a.params.lossFunction !== b.params.lossFunction);
      const ratio = comparable && ratioLabels.test(ma.label) && x !== null && y !== null && x > 0 && y >= 0 ? finite(y / x) : null;
      return { label: ma.label, unit: ma.unit ?? '', a: ma.value, b: mb?.value, difference: comparable && x !== null && y !== null ? finite(y - x) : null,
        ratio, percent: ratio !== null ? finite((ratio - 1) * 100) : null };
    }),
  };
}
