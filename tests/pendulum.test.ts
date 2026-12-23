import { describe, expect, it } from 'vitest';
import {
  ellipticPeriod,
  simulatePendulum,
  smallAnglePeriod,
} from '../src/simulations/simplePendulum/engine';

describe('simple pendulum engine', () => {
  it('computes the small-angle period for a 1 m pendulum on Earth', () => {
    expect(smallAnglePeriod(1, 9.81)).toBeCloseTo(2.0060667, 5);
  });

  it('computes the Moon period for a 2 m pendulum', () => {
    const t0 = smallAnglePeriod(2, 1.62);
    const exact = ellipticPeriod(2, 1.62, (10 * Math.PI) / 180);
    expect(t0).toBeCloseTo(6.9813, 3);
    // For 10 degrees the nonlinear correction is about 0.19%.
    expect(exact / t0).toBeCloseTo(1.0019, 3);
    expect(exact).toBeCloseTo(6.9946, 2);
  });

  it('increases the period with amplitude and stays above the small-angle limit', () => {
    const small = ellipticPeriod(1, 9.81, (2 * Math.PI) / 180);
    const medium = ellipticPeriod(1, 9.81, (30 * Math.PI) / 180);
    const large = ellipticPeriod(1, 9.81, (80 * Math.PI) / 180);
    expect(small).toBeGreaterThanOrEqual(smallAnglePeriod(1, 9.81));
    expect(medium).toBeGreaterThan(small);
    expect(large).toBeGreaterThan(medium);
    // 80 degrees has a known nonlinear period lengthening of about 13.7%.
    expect(large / smallAnglePeriod(1, 9.81)).toBeGreaterThan(1.13);
    expect(large / smallAnglePeriod(1, 9.81)).toBeLessThan(1.15);
  });

  it('conserves energy and matches the elliptic period for an undamped run', () => {
    const result = simulatePendulum({
      length: 1,
      gravity: 9.81,
      initialAngle: 20,
      mass: 1,
      damping: 0,
    });
    expect(result.samples[0].thetaDeg).toBeCloseTo(20, 8);
    expect(result.samples[0].omega).toBeCloseTo(0, 8);
    expect(result.initialEnergy).toBeGreaterThan(0.58);
    expect(result.initialEnergy).toBeLessThan(0.60);
    expect(result.maxSpeed).toBeCloseTo(Math.sqrt(2 * 9.81 * 1 * (1 - Math.cos((20 * Math.PI) / 180))), 4);
    expect(result.periodMeasured).toBeCloseTo(ellipticPeriod(1, 9.81, (20 * Math.PI) / 180), 3);
    expect(result.energyRetainedPct).toBeCloseTo(100, 1);
    expect(result.nonlinearCorrectionPct).toBeGreaterThan(0.5);
    expect(result.method).toMatch(/Runge-Kutta|RK4/i);
    for (const s of result.samples) {
      expect(Number.isFinite(s.theta)).toBe(true);
      expect(Number.isFinite(s.omega)).toBe(true);
      expect(s.total).toBeLessThan(result.initialEnergy * 1.002);
    }
  });

  it('dissipates energy when damping is present and measures a longer period', () => {
    const undamped = simulatePendulum({ length: 1, gravity: 9.81, initialAngle: 30, mass: 2, damping: 0 });
    const damped = simulatePendulum({ length: 1, gravity: 9.81, initialAngle: 30, mass: 2, damping: 0.15 });
    expect(damped.energyRetainedPct).toBeLessThan(90);
    expect(damped.maxSpeed).toBeCloseTo(undamped.maxSpeed, 6);
    // With large amplitude and damping, the swing shrinks quickly, so the
    // measured period falls between the small-angle limit and the undamped
    // finite-amplitude period.
    expect(damped.periodMeasured).toBeLessThan(damped.periodExact);
    expect(damped.periodMeasured).toBeGreaterThan(damped.periodSmall);
    expect(damped.samples.at(-1)!.total).toBeLessThan(undamped.samples.at(-1)!.total);
    // In the small-angle regime, viscous damping lengthens the period slightly.
    const smallUndamped = simulatePendulum({ length: 1, gravity: 9.81, initialAngle: 2, mass: 2, damping: 0 });
    const smallDamped = simulatePendulum({ length: 1, gravity: 9.81, initialAngle: 2, mass: 2, damping: 0.15 });
    expect(smallDamped.periodMeasured).toBeGreaterThan(smallUndamped.periodExact);
  });

  it('scales the period as sqrt(L/g) and returns an evenly sampled graph', () => {
    const earth = simulatePendulum({ length: 1.5, gravity: 9.81, initialAngle: 15, mass: 1, damping: 0 });
    const moon = simulatePendulum({ length: 1.5, gravity: 1.62, initialAngle: 15, mass: 1, damping: 0 });
    expect(moon.periodMeasured / earth.periodMeasured).toBeCloseTo(Math.sqrt(9.81 / 1.62), 2);
    const xs = earth.graphSamples.map((s) => s.t);
    expect(xs[0]).toBe(0);
    expect(xs.at(-1)).toBeCloseTo(earth.duration, 6);
    expect(xs.length).toBeGreaterThan(100);
    expect(xs[xs.length >> 1]).toBeGreaterThan(xs[0]);
  });

  it('rejects non-finite or non-physical inputs', () => {
    expect(() =>
      simulatePendulum({ length: -1, gravity: 9.81, initialAngle: 20, mass: 1, damping: 0 }),
    ).toThrow();
    expect(() =>
      simulatePendulum({ length: 1, gravity: Number.NaN, initialAngle: 20, mass: 1, damping: 0 }),
    ).toThrow();
  });
});
