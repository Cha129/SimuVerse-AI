import { getSimulation } from '../simulations/registry';
import type { ParameterValues, SimulationResult } from '../simulations/types';
import { compareResults } from './compare';
import { captureRun, exactParams, nextNotebookChallenge, notebookId, type NotebookEntry, type NotebookProgress } from './notebook';
import { paramsEqual } from './validation';

export function resolveNotebook(entries: NotebookEntry[], id: string, simulationId: string, comparison: boolean) {
  return entries.find((e) => e.id === id && e.simulationId === simulationId && Boolean(e.currentB) === comparison) ?? null;
}

export function recordExperiment(entry: NotebookEntry, params: ParameterValues, result: SimulationResult | null, progress: NotebookProgress, difficulty: NotebookEntry['difficulty'], capture = false): NotebookEntry {
  const meta = getSimulation(entry.simulationId)!;
  const changed = Boolean(result?.valid && exactParams(meta, params) && !paramsEqual(entry.current, params));
  const at = new Date().toISOString();
  const lock = progress.unlocked >= 1 && !entry.hypothesisRunId;
  const last = entry.runs.at(-1);
  const record = result?.valid && (lock || capture || progress.unlocked >= 2) && (!last || !paramsEqual(last.params, params));
  const snapshot = record && result ? captureRun(meta, params, result) : undefined;
  const activeRun = result?.valid ? snapshot ?? last : undefined;
  return {
    ...entry, updatedAt: at, difficulty, progress, current: changed ? { ...params } : entry.current,
    configurations: changed ? [...entry.configurations, { at, a: { ...params } }] : entry.configurations,
    runs: snapshot ? [...entry.runs, snapshot] : entry.runs,
    hypothesisRunId: lock ? activeRun?.id : entry.hypothesisRunId,
    observationRunId: (progress.unlocked >= 2 && entry.progress.unlocked < 2 || progress.observation !== entry.progress.observation) ? activeRun?.id ?? entry.observationRunId : entry.observationRunId,
    evaluationRunId: progress.evaluation !== entry.progress.evaluation ? (progress.evaluation ? activeRun?.id : undefined) : entry.evaluationRunId,
    assignedChallenge: entry.assignedChallenge ?? (progress.unlocked >= 4 ? nextNotebookChallenge({ ...entry, progress }) : undefined),
  };
}

export function recordComparison(entry: NotebookEntry, a: ParameterValues, b: ParameterValues, resultA: SimulationResult, resultB: SimulationResult, difficulty: NotebookEntry['difficulty']): NotebookEntry {
  const meta = getSimulation(entry.simulationId)!;
  if (!entry.currentB || !resultA.valid || !resultB.valid || !exactParams(meta, a) || !exactParams(meta, b)) throw new Error('Cannot record an invalid comparison.');
  const at = new Date().toISOString();
  const changed = !paramsEqual(entry.current, a) || !paramsEqual(entry.currentB, b);
  const last = entry.comparisons.at(-1);
  const comparisons = last && !changed ? entry.comparisons : [...entry.comparisons, {
    id: notebookId(), a: captureRun(meta, a, resultA), b: captureRun(meta, b, resultB), ...compareResults(meta, a, b, resultA, resultB),
  }];
  return { ...entry, difficulty, updatedAt: at, current: { ...a }, currentB: { ...b }, comparisons,
    configurations: changed ? [...entry.configurations, { at, a: { ...a }, b: { ...b } }] : entry.configurations };
}
