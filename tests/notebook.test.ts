import { describe, expect, it } from 'vitest';
import { getSimulation, simulations } from '../src/simulations/registry';
import { createNotebook, captureRun, readNotebook, saveNotebook, removeNotebook, duplicateNotebook, comparisonDetails, comparisonGraphs, filterNotebook, notebookRoute, EMPTY_PROGRESS } from '../src/lib/notebook';

const meta = getSimulation('simple_pendulum')!;
const a = { ...meta.defaultParams, gravity: 9.81 };
const b = { ...a, gravity: 1.62 };
function memory() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
}

describe('scientific notebook', () => {
  it.each(simulations.map((m) => [m.id, m] as const))('captures a real, persistable run for %s', (_, model) => {
    const storage = memory();
    const result = model.compute(model.defaultParams);
    const entry = createNotebook(model, model.defaultParams);
    entry.runs.push(captureRun(model, model.defaultParams, result));
    saveNotebook(entry, storage);
    expect(readNotebook(storage).entries[0].runs[0].measurements).toEqual(result.measurements);
  });

  it('round trips both scenarios, hypothesis, stage, observations and conclusion', () => {
    const storage = memory();
    const entry = createNotebook(meta, a, { second: b, labels: ['Earth', 'Moon'] });
    entry.progress = { ...EMPTY_PROGRESS, stage: 4, unlocked: 4, prediction: 'The Moon is slower', observation: 'The periods differ', reflection: 'Lower gravity increases period', completed: true };
    saveNotebook(entry, storage);
    const restored = readNotebook(storage).entries[0];
    expect(restored).toEqual(entry);
    expect(notebookRoute(restored)).toBe(`/compare/${meta.id}?notebook=${entry.id}`);
    expect(restored.currentB).toEqual(b);
  });

  it('copies snapshots, retains actual graph samples and encodes missing samples as gaps', () => {
    const result = meta.compute(a);
    result.graphs[0].series[0].data[1].y = NaN;
    const run = captureRun(meta, a, result);
    const first = run.measurements[0].value;
    result.measurements[0].value = 'different';
    expect(run.measurements[0].value).toBe(first);
    expect(run.graphs[0].series[0].points[1][1]).toBeNull();
  });

  it('migrates legacy records without inventing historical results or modifying invalid configurations', () => {
    const storage = memory();
    const time = new Date().toISOString();
    const legacy = { id: 'old', name: 'Moon lab', params: b, simulationId: meta.id, difficulty: 'beginner', createdAt: time, updatedAt: time };
    storage.setItem('simuverse:saved:v1', JSON.stringify([legacy, { ...legacy, id: 'bad', params: { ...b, gravity: -2 } }]));
    const loaded = readNotebook(storage);
    expect(loaded.entries[0].current).toEqual(b);
    expect(loaded.entries[0].runs).toEqual([]);
    expect(loaded.skipped).toBe(1);
    expect(() => createNotebook(meta, { gravity: 1.62 })).toThrow();
    removeNotebook('old', storage);
    expect(readNotebook(storage).entries).toEqual([]);
    expect(storage.getItem('simuverse:saved:v1')).toContain('Moon lab');
  });

  it('preserves invalid documents and surfaces write failures', () => {
    const storage = memory();
    storage.setItem('simuverse:notebook:v1', 'broken');
    expect(readNotebook(storage).error).toBeTruthy();
    expect(() => saveNotebook(createNotebook(meta, a), storage)).toThrow();
    expect(storage.getItem('simuverse:notebook:v1')).toBe('broken');
    expect(() => saveNotebook(createNotebook(meta, a), { ...memory(), setItem() { throw new Error('Quota exceeded'); } })).toThrow();
  });

  it('duplicates, searches by concept, filters, sorts and deletes', () => {
    const storage = memory();
    const entry = createNotebook(meta, a, { title: 'Gravity lab' });
    const copy = duplicateNotebook(entry);
    expect(copy.id).not.toBe(entry.id);
    expect(copy.title).toContain('copy');
    copy.createdAt = '2020-02-01T00:00:00.000Z';
    saveNotebook(entry, storage);
    saveNotebook(copy, storage);
    expect(filterNotebook(readNotebook(storage).entries, { query: 'pendulum', subject: meta.category, status: 'in-progress', sort: 'createdAt' }).map((e) => e.id)).toEqual([entry.id, copy.id]);
    removeNotebook(copy.id, storage);
    expect(readNotebook(storage).entries.map((e) => e.id)).toEqual([entry.id]);
  });

  it('derives comparison variables and finite same-unit changes without dividing by zero or parsing text as data', () => {
    const entry = createNotebook(meta, a, { second: b });
    const first = captureRun(meta, a, { ...meta.compute(a), measurements: [{ label: 'Test', value: '0', unit: 's' }, { label: 'Range', value: '1 to 2', unit: 's' }] });
    const second = captureRun(meta, b, { ...meta.compute(b), measurements: [{ label: 'Test', value: '4', unit: 's' }, { label: 'Range', value: '3 to 4', unit: 's' }] });
    const detail = comparisonDetails(entry, first, second);
    expect(detail.independent).toEqual(['gravity']);
    expect(detail.rows[0]).toMatchObject({ difference: 4, ratio: null, percent: null });
    expect(detail.rows[1]).toMatchObject({ difference: null, ratio: null, percent: null });
  });

  it('rejects modifications to captured evidence while allowing student notes', () => {
    const storage = memory();
    const entry = createNotebook(meta, a);
    entry.runs.push(captureRun(meta, a, meta.compute(a)));
    saveNotebook(entry, storage);
    saveNotebook({ ...entry, notes: 'Kept separate from the result.' }, storage);
    const bad = structuredClone(entry);
    bad.runs[0].measurements[0].value = 'overwritten';
    expect(() => saveNotebook(bad, storage)).toThrow(/historical/i);
    expect(readNotebook(storage).entries[0].notes).toBe('Kept separate from the result.');
  });

  it('overlays only matching axes and retains each scenario’s saved samples', () => {
    const first = captureRun(meta, a, meta.compute(a)), second = captureRun(meta, b, meta.compute(b));
    const overlay = comparisonGraphs(first, second)[0];
    expect(overlay.series.map((s) => s.name)).toEqual(['A · θ(t)', 'B · θ(t)']);
    expect(overlay.series[1].points).toEqual(second.graphs[0].series[0].points);
    second.graphs[0].xUnit = 'min';
    expect(comparisonGraphs(first, second).some((g) => g.id === overlay.id)).toBe(false);
  });

  it('does not overwrite data after a different tab saved or deleted the record', () => {
    const storage = memory();
    const entry = createNotebook(meta, a);
    saveNotebook(entry, storage);
    saveNotebook({ ...entry, updatedAt: '2024-12-12T12:00:00.000Z', notes: 'Other tab' }, storage);
    expect(() => saveNotebook({ ...entry, notes: 'Stale' }, storage, entry.updatedAt)).toThrow(/another/i);
    removeNotebook(entry.id, storage);
    expect(() => saveNotebook(entry, storage, entry.updatedAt)).toThrow(/another/i);
  });
});
