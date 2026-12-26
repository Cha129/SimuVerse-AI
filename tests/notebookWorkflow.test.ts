import { describe, expect, it } from 'vitest';
import { getSimulation } from '../src/simulations/registry';
import { createNotebook, EMPTY_PROGRESS } from '../src/lib/notebook';
import { recordExperiment, recordComparison, resolveNotebook } from '../src/lib/notebookWorkflow';

const meta = getSimulation('simple_pendulum')!;
const earth = meta.defaultParams;
const moon = { ...earth, gravity: 1.62 };

describe('notebook recording', () => {
  it('keeps the challenge assigned at reflection even after the evaluation is edited', () => {
    const entry = createNotebook(meta, earth);
    const progress = { ...EMPTY_PROGRESS, stage: 4, unlocked: 4, prediction: 'Gravity changes the period.', observation: 'The periods differ.' };
    const reflected = recordExperiment(entry, earth, meta.compute(earth), progress, entry.difficulty);
    expect(reflected.assignedChallenge).toContain('distinguish competing predictions');
    const edited = recordExperiment(reflected, earth, meta.compute(earth), { ...progress, evaluation: 'supported' }, entry.difficulty);
    expect(edited.assignedChallenge).toBe(reflected.assignedChallenge);
  });
  it('locks the actual baseline, captures observations, and keeps earlier results when parameters change', () => {
    const entry = createNotebook(meta, moon);
    const prediction = { ...EMPTY_PROGRESS, stage: 1, unlocked: 1, prediction: 'Lower gravity lengthens the period.' };
    const locked = recordExperiment(entry, earth, meta.compute(earth), prediction, entry.difficulty);
    expect(locked.initial).toEqual(moon);
    expect(locked.runs.find((r) => r.id === locked.hypothesisRunId)?.params).toEqual(earth);
    expect(locked.runs).toHaveLength(1);
    const observed = recordExperiment(locked, moon, meta.compute(moon), { ...prediction, stage: 2, unlocked: 2 }, entry.difficulty);
    expect(observed.current).toEqual(moon);
    expect(observed.runs[0]).toEqual(locked.runs[0]);
    expect(observed.runs[1].measurements).toEqual(meta.compute(moon).measurements);
    expect(recordExperiment(observed, moon, meta.compute(moon), { ...observed.progress, observation: 'A longer period.' }, entry.difficulty).runs).toHaveLength(2);
  });
  it('captures both sides atomically and restores no defaults for missing or mismatched entries', () => {
    const entry = createNotebook(meta, earth, { second: moon });
    const snapshot = recordComparison(entry, earth, moon, meta.compute(earth), meta.compute(moon), entry.difficulty);
    expect(snapshot.comparisons[0].b.measurements).toEqual(meta.compute(moon).measurements);
    expect(resolveNotebook([snapshot], entry.id, meta.id, true)).toEqual(snapshot);
    expect(resolveNotebook([snapshot], entry.id, meta.id, false)).toBeNull();
    expect(resolveNotebook([], entry.id, meta.id, true)).toBeNull();
  });

  it('does not attribute period differences to gravity when only damping changed', () => {
    const damped = { ...earth, damping: 0.5 };
    const entry = createNotebook(meta, earth, { second: damped });
    const pair = recordComparison(entry, earth, damped, meta.compute(earth), meta.compute(damped), entry.difficulty).comparisons[0];
    expect(pair.bullets.join(' ')).not.toContain('difference comes from gravity');
    expect(pair.bullets.join(' ')).toContain('Damping differs');
  });
});
