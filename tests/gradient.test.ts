import { describe, expect, it } from 'vitest';
import {
  getLoss,
  runGradientDescent,
  simulateGradient,
} from '../src/simulations/gradientDescent/engine';

const base = { lossFunction: 'quadratic' as const, initialX: -1, maxIterations: 40 };

describe('gradient descent engine', () => {
  it('uses the analytic quadratic gradient for the first update', () => {
    const run = runGradientDescent({ ...base, learningRate: 0.3, maxIterations: 1 });
    expect(run.points).toHaveLength(2);
    expect(run.points[0].gradient).toBeCloseTo(-2, 12);
    expect(run.points[1].x).toBeCloseTo(-0.4, 12); // -1 - 0.3 * (-2)
    expect(run.points[1].loss).toBeCloseTo(0.5 * (-1.4) ** 2 + 0.25, 12);
    expect(run.points[1].gradient).toBeCloseTo(-1.4, 12);
    expect(run.converged).toBe(false);
  });

  it('converges to the quadratic minimum with the stable learning rate', () => {
    const run = runGradientDescent({ ...base, learningRate: 0.3, maxIterations: 30 });
    expect(run.converged).toBe(true);
    expect(run.diverged).toBe(false);
    expect(run.finalX).toBeCloseTo(1, 3);
    expect(run.finalLoss).toBeCloseTo(0.25, 3);
    expect(Math.abs(run.finalGradient)).toBeLessThan(1e-4);
    // Loss must fall monotonically for eta < 1.
    for (let i = 1; i < run.points.length; i += 1) {
      expect(run.points[i].loss).toBeLessThanOrEqual(run.points[i - 1].loss + 1e-12);
    }
  });

  it('shows slower convergence for a smaller learning rate', () => {
    const slow = runGradientDescent({ ...base, learningRate: 0.05, maxIterations: 40 });
    const stable = runGradientDescent({ ...base, learningRate: 0.3, maxIterations: 40 });
    expect(slow.converged).toBe(false); // 40 steps of 5% is not enough to hit 1e-4
    expect(stable.converged).toBe(true);
    expect(slow.steps).toBeGreaterThan(stable.steps);
    expect(slow.finalLoss).toBeGreaterThan(stable.finalLoss);
    expect(slow.finalX).toBeCloseTo(1 - 2 * 0.95 ** 40, 8);
  });

  it('oscillates but converges when 1 < eta < 2', () => {
    const run = runGradientDescent({ ...base, learningRate: 1.2, maxIterations: 60 });
    expect(run.converged).toBe(true);
    expect(run.diverged).toBe(false);
    // First two iterates jump across the minimum at x = 1.
    expect(run.points[1].x).toBeCloseTo(1.4, 12);
    expect(run.points[2].x).toBeCloseTo(0.92, 12);
    expect(run.points[1].x).toBeGreaterThan(1);
    expect(run.points[2].x).toBeLessThan(1);
    const losses = run.points.map((p) => p.loss);
    expect(losses[2]).toBeLessThan(losses[0]);
  });

  it('diverges when eta is above the stability limit of 2', () => {
    const run = runGradientDescent({ ...base, learningRate: 2.1, maxIterations: 25 });
    expect(run.diverged).toBe(true);
    expect(run.converged).toBe(false);
    expect(Math.abs(run.finalX)).toBeLessThanOrEqual(25);
    const result = simulateGradient({ ...base, lossFunction: 'quadratic', learningRate: 2.1, maxIterations: 25 });
    expect(result.measurements.find((m) => m.label === 'Outcome')?.value).toBe('Diverged');
  });

  it('finds a double-well minimum and can jump basins with a large step', () => {
    const loss = getLoss('double_well');
    expect(loss.grad(1)).toBeCloseTo(0, 12);
    expect(loss.grad(-1)).toBeCloseTo(0, 12);
    const left = runGradientDescent({ lossFunction: 'double_well', learningRate: 0.2, initialX: -1.6, maxIterations: 40 });
    expect(left.converged).toBe(true);
    expect(left.finalX).toBeCloseTo(-1, 3);
    expect(left.finalLoss).toBeCloseTo(-0.25, 3);
    const jump = runGradientDescent({ lossFunction: 'double_well', learningRate: 0.8, initialX: -1.6, maxIterations: 40 });
    expect(jump.converged).toBe(true);
    expect(jump.finalX).toBeCloseTo(1, 3);
    expect(jump.points.some((p) => p.x > 0)).toBe(true);
  });

  it('builds real comparison runs and validates parameters', () => {
    const result = simulateGradient({ lossFunction: 'quadratic', learningRate: 0.3, initialX: -1, maxIterations: 30 });
    expect(result.duration).toBeGreaterThan(0);
    expect(result.graphs).toHaveLength(2);
    expect(result.data.comparison).toHaveLength(3);
    expect(result.data.comparison.map((r) => r.learningRate)).toEqual([0.05, 0.3, 1.2]);
    expect(result.data.curve.length).toBeGreaterThan(100);
    expect(result.graphs[0].series[0].data.length).toBe(result.data.run.points.length);
    expect(() => simulateGradient({ lossFunction: 'quadratic', learningRate: 0, initialX: 0, maxIterations: 10 })).toThrow();
    expect(() => simulateGradient({ lossFunction: 'quadratic', learningRate: 0.3, initialX: -1, maxIterations: 2.5 })).toThrow();
    expect(() => simulateGradient({ lossFunction: 'nope' as never, learningRate: 0.3, initialX: -1, maxIterations: 10 })).toThrow();
  });
});
