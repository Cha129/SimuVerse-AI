import { describe, expect, it } from 'vitest';
import {
  interferenceState,
  resultantAmplitude,
  sampleWaves,
  simulateWaves,
  wavelength,
} from '../src/simulations/waveInterference/engine';

const base = {
  amplitude1: 2,
  amplitude2: 2,
  frequency1: 0.8,
  frequency2: 0.8,
  waveSpeed: 2,
  phaseDiff: 0,
};

describe('wave interference engine', () => {
  it('keeps wavelength, frequency and speed consistent', () => {
    const r = simulateWaves(base);
    expect(wavelength(2, 0.8)).toBeCloseTo(2.5, 10);
    expect(r.lambda1).toBeCloseTo(2.5, 10);
    expect(r.lambda2).toBeCloseTo(2.5, 10);
    expect(r.period1).toBeCloseTo(1 / 0.8, 10);
    expect(r.lambda1 * r.params.frequency1).toBeCloseTo(r.params.waveSpeed, 10);
  });

  it('computes resultant amplitudes for constructive, destructive and quadrature phases', () => {
    expect(resultantAmplitude(2, 2, 0)).toBeCloseTo(4, 10);
    expect(resultantAmplitude(2, 2, Math.PI)).toBeCloseTo(0, 10);
    expect(resultantAmplitude(3, 4, Math.PI / 2)).toBeCloseTo(5, 10);
    expect(resultantAmplitude(4, 2, Math.PI)).toBeCloseTo(2, 10);
  });

  it('classifies interference states from phase and frequencies', () => {
    expect(interferenceState(base).kind).toBe('constructive');
    expect(interferenceState({ ...base, phaseDiff: 180 }).kind).toBe('destructive');
    expect(interferenceState({ ...base, phaseDiff: 90 }).kind).toBe('partial');
    const beats = interferenceState({ ...base, frequency2: 0.6 });
    expect(beats.kind).toBe('beats');
    expect(beats.beatFrequency).toBeCloseTo(0.2, 10);
  });

  it('superposes two travelling waves sample by sample', () => {
    const params = { ...base, amplitude1: 3, amplitude2: 4, frequency1: 1, frequency2: 1, waveSpeed: 2, phaseDiff: 90 };
    const atOrigin = sampleWaves(params, 0);
    expect(atOrigin.points[0].x).toBe(0);
    expect(atOrigin.points[0].y1).toBeCloseTo(3, 10);
    expect(atOrigin.points[0].y2).toBeCloseTo(0, 10);
    expect(atOrigin.points[0].sum).toBeCloseTo(3, 10);

    const later = sampleWaves(params, 0.125);
    // y1 = 3 cos(πx − 2πt), y2 = 4 cos(πx − 2πt + π/2)
    for (const pt of later.points.slice(0, 20)) {
      const expected1 = 3 * Math.cos(Math.PI * pt.x - 2 * Math.PI * 0.125);
      const expected2 = 4 * Math.cos(Math.PI * pt.x - 2 * Math.PI * 0.125 + Math.PI / 2);
      expect(pt.y1).toBeCloseTo(expected1, 10);
      expect(pt.y2).toBeCloseTo(expected2, 10);
      expect(pt.sum).toBeCloseTo(expected1 + expected2, 10);
    }
  });

  it('reports beating and no fixed resultant amplitude when frequencies differ', () => {
    const r = simulateWaves({ ...base, frequency1: 1, frequency2: 0.8, waveSpeed: 2 });
    expect(r.classification.kind).toBe('beats');
    expect(r.resultantAmplitude).toBeNull();
    expect(r.beatFrequency).toBeCloseTo(0.2, 10);
    // Wavelengths are distinct in the same medium: λ = v / f.
    expect(r.lambda1).toBeCloseTo(2, 10);
    expect(r.lambda2).toBeCloseTo(2.5, 10);
    expect(r.graphs[0].series[0].data.length).toBeGreaterThan(40);
  });

  it('describes destructive interference when amplitudes are unequal', () => {
    const r = simulateWaves({ ...base, amplitude1: 4, amplitude2: 2, phaseDiff: 180 });
    expect(r.classification.kind).toBe('destructive');
    expect(r.resultantAmplitude).toBeCloseTo(2, 10);
    expect(r.classification.label).toMatch(/partial cancellation/i);
    expect(r.summary).toMatch(/2\.00/);
  });

  it('produces a spatial domain with finite values and rejects invalid inputs', () => {
    const r = simulateWaves(base);
    expect(r.domainLength).toBeGreaterThan(2.5);
    expect(r.domainLength).toBeLessThanOrEqual(12);
    for (const pt of r.spatialSamples) {
      expect(Number.isFinite(pt.sum)).toBe(true);
    }
    expect(() => simulateWaves({ ...base, waveSpeed: 0 })).toThrow();
    expect(() => simulateWaves({ ...base, frequency1: Number.POSITIVE_INFINITY })).toThrow();
    expect(() => simulateWaves({ ...base, amplitude1: -1 })).toThrow();
  });
});
