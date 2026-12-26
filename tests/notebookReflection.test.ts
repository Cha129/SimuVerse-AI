import { describe, expect, it, vi } from 'vitest';
import { getSimulation } from '../src/simulations/registry';
import { captureRun, createNotebook } from '../src/lib/notebook';
import { reflectOnRun } from '../src/lib/notebookReflection';

const meta = getSimulation('simple_pendulum')!;
const entry = createNotebook(meta, meta.defaultParams);
const snapshot = captureRun(meta, entry.current, meta.compute(entry.current));

describe('notebook reflection', () => {
  it('uses captured historical measurements, not a fresh computation, when they differ', async () => {
    const request = vi.fn();
    const historical = { ...snapshot, measurements: [{ label: 'Historical period', value: '2.84', unit: 's' }] };
    const answer = await reflectOnRun(entry, historical, 'summary', request);
    expect(request).not.toHaveBeenCalled();
    expect(answer.answer).toContain('2.84 s');
    expect(answer.runId).toBe(snapshot.id);
  });

  it('grounds offline fallback and does not let a live reply change saved results', async () => {
    const request = vi.fn().mockResolvedValue({ mode: 'live', reply: { answer: 'The measured period was 99999 seconds.' } });
    const answer = await reflectOnRun(entry, snapshot, 'hypothesis', request);
    expect(answer.mode).toBe('demo');
    expect(answer.answer).toContain(snapshot.measurements[0].value);
    expect(answer.answer).not.toContain('99999');
    expect(entry.progress.prediction).toBe('');
    expect(request.mock.calls[0][0].params).toEqual(snapshot.params);
  });
});
