import { describe, expect, it } from 'vitest';
import { getSimulation, simulations } from '../src/simulations/registry';
import { sanitizeParams, validateParams } from '../src/lib/validation';

describe('simulation registry', () => {
  it('registers seven implemented simulations with schemas and default parameters', () => {
    expect(simulations).toHaveLength(7);
    const ids = simulations.map((s) => s.id);
    expect(ids).toEqual([
      'simple_pendulum',
      'wave_interference',
      'orbital_mechanics',
      'matrix_transformations',
      'function_explorer',
      'gradient_descent',
      'kmeans_clustering',
    ]);
    for (const sim of simulations) {
      expect(sim.schema).toBeDefined();
      expect(sim.learning.objectives.length).toBeGreaterThanOrEqual(3);
      expect(sim.learning.formulas.length).toBeGreaterThanOrEqual(3);
      expect(sim.presets.length).toBeGreaterThanOrEqual(3);
      const valid = validateParams(sim, sim.defaultParams);
      expect(valid.success, `${sim.id}: ${valid.success ? '' : valid.errors.join('; ')}`).toBe(true);
      // Every default parameter must have a matching spec and every non-hidden preset key must exist.
      for (const spec of sim.parameters) {
        expect(Object.prototype.hasOwnProperty.call(sim.defaultParams, spec.key), `${sim.id}.${spec.key}`).toBe(true);
      }
      for (const preset of sim.presets) {
        for (const key of Object.keys(preset.values)) {
          expect(sim.parameters.some((p) => p.key === key), `${sim.id} preset ${preset.id} key ${key}`).toBe(true);
        }
        const merged = { ...sim.defaultParams, ...preset.values };
        const check = validateParams(sim, merged);
        expect(check.success, `${sim.id} preset ${preset.id}: ${check.success ? '' : check.errors.join('; ')}`).toBe(true);
      }
      if (sim.compare.enabled) {
        const b = validateParams(sim, { ...sim.defaultParams, ...sim.compare.defaultB });
        expect(b.success, `${sim.id} compare B: ${b.success ? '' : b.errors.join('; ')}`).toBe(true);
      }
    }
  });

  it('returns undefined for unknown simulation identifiers', () => {
    expect(getSimulation('simple_pendulum')?.title).toBe('Simple Pendulum');
    expect(getSimulation('unknown')).toBeUndefined();
    expect(getSimulation('__proto__')).toBeUndefined();
  });
});

describe('parameter validation and sanitisation', () => {
  it('rejects out-of-range and non-finite values', () => {
    const sim = getSimulation('simple_pendulum')!;
    expect(validateParams(sim, { ...sim.defaultParams, length: -2 }).success).toBe(false);
    expect(validateParams(sim, { ...sim.defaultParams, gravity: Number.POSITIVE_INFINITY }).success).toBe(false);
    expect(validateParams(sim, { ...sim.defaultParams, initialAngle: 'abc' }).success).toBe(false);
    expect(validateParams(sim, { ...sim.defaultParams, damping: 99 }).success).toBe(false);
  });

  it('coerces numeric strings and clamps untrusted AI values with caveats', () => {
    const sim = getSimulation('simple_pendulum')!;
    const parsed = validateParams(sim, { ...sim.defaultParams, length: '2.5', initialAngle: '30' });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.length).toBe(2.5);
      expect(parsed.data.initialAngle).toBe(30);
    }
    const result = sanitizeParams(sim, { length: '3.5', gravity: '1.62', initialAngle: 500, damping: -1 });
    expect(result.params.length).toBe(3.5);
    expect(result.params.gravity).toBe(1.62);
    expect(result.params.initialAngle).toBe(sim.defaultParams.initialAngle);
    expect(result.params.damping).toBe(sim.defaultParams.damping);
    expect(result.repaired).toBe(true);
    expect(result.caveats.join(' ')).toMatch(/Initial angle/);
    expect(result.caveats.join(' ')).toMatch(/Damping/);
    expect(validateParams(sim, result.params).success).toBe(true);
  });

  it('accepts select labels, rejects unknown selects and enforces custom-expression checks', () => {
    const fn = getSimulation('function_explorer')!;
    const labelled = sanitizeParams(fn, { ...fn.defaultParams, family: 'Trigonometric' });
    expect(labelled.params.family).toBe('sine');
    // Custom expression with JavaScript is rejected by postValidate; defaults are restored.
    const bad = sanitizeParams(fn, { ...fn.defaultParams, family: 'custom', expression: 'alert(1)' });
    expect(bad.params.family).toBe(fn.defaultParams.family);
    expect(bad.caveats.join(' ')).toMatch(/default experiment was restored/i);

    const fnCheck = validateParams(fn, { ...fn.defaultParams, family: 'custom', expression: 'a*x^2 + b*x + c', a: 2 });
    expect(fnCheck.success).toBe(true);
    // Domain inversion is a cross-field error.
    expect(validateParams(fn, { ...fn.defaultParams, domainMin: 5, domainMax: 2 }).success).toBe(false);
  });

  it('handles integer parameters and gradient learning-rate limits', () => {
    const km = getSimulation('kmeans_clustering')!;
    expect(validateParams(km, { ...km.defaultParams, clusters: 2.5 }).success).toBe(false);
    const clean = sanitizeParams(km, { clusters: '4', points: 120.4, seed: 999999 });
    expect(clean.params.clusters).toBe(4);
    expect(clean.params.seed).toBe(km.defaultParams.seed);
    expect(clean.params.points).toBe(km.defaultParams.points);

    const gd = getSimulation('gradient_descent')!;
    expect(validateParams(gd, { ...gd.defaultParams, learningRate: 2.5 }).success).toBe(true);
    expect(validateParams(gd, { ...gd.defaultParams, learningRate: 2.51 }).success).toBe(false);
    expect(validateParams(gd, { ...gd.defaultParams, maxIterations: 3.2 }).success).toBe(false);
  });
});
