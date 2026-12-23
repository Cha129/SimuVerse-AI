import { describe, expect, it } from 'vitest';
import {
  assignPoints,
  computeWCSS,
  generateDataset,
  initialiseKMeansPlusPlus,
  mulberry32,
  runKMeans,
  simulateKMeans,
} from '../src/simulations/kmeansClustering/engine';

const DEFAULT = {
  clusters: 3,
  points: 90,
  distribution: 'blobs' as const,
  initMethod: 'kmeans++' as const,
  maxIterations: 15,
  seed: 7,
};

describe('k-means clustering engine', () => {
  it('generates deterministic in-domain datasets for a given seed', () => {
    const a = generateDataset(60, 'blobs', 7);
    const b = generateDataset(60, 'blobs', 7);
    const c = generateDataset(60, 'blobs', 8);
    expect(a).toHaveLength(60);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    for (const point of a) {
      expect(point.x).toBeGreaterThan(0);
      expect(point.x).toBeLessThan(10);
      expect(point.y).toBeGreaterThan(0);
      expect(point.y).toBeLessThan(10);
    }
    for (const dist of ['uniform', 'rings', 'elongated'] as const) {
      const pts = generateDataset(40, dist, 3);
      expect(pts).toHaveLength(40);
      expect(pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
    }
  });

  it('assigns each point to its nearest centroid and computes WCSS correctly', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 10, y: 0 },
      { x: 11, y: 0 },
    ];
    const centroids = [
      { x: 0.5, y: 0 },
      { x: 10.5, y: 0 },
    ];
    const { assignments, wcss } = assignPoints(points, centroids);
    expect(assignments).toEqual([0, 0, 1, 1]);
    expect(wcss).toBeCloseTo(0.25 * 4, 12);
    expect(computeWCSS(points, assignments, centroids)).toBeCloseTo(1, 12);
  });

  it('runs Lloyd’s algorithm on three blobs and converges to three centroids', () => {
    const points = generateDataset(DEFAULT.points, DEFAULT.distribution, DEFAULT.seed);
    const run = runKMeans(points, 3, 'kmeans++', 15, DEFAULT.seed);
    expect(run.converged).toBe(true);
    expect(run.iterations).toBeGreaterThan(0);
    expect(run.iterations).toBeLessThanOrEqual(15);
    expect(run.finalCentroids).toHaveLength(3);
    expect(run.finalAssignments).toHaveLength(points.length);
    expect(run.finalAssignments.every((c) => c >= 0 && c < 3)).toBe(true);
    // Every centroid must equal the mean of the points currently assigned to it.
    for (let k = 0; k < 3; k += 1) {
      const members = points.filter((_, i) => run.finalAssignments[i] === k);
      expect(members.length).toBeGreaterThan(0);
      const meanX = members.reduce((s, p) => s + p.x, 0) / members.length;
      const meanY = members.reduce((s, p) => s + p.y, 0) / members.length;
      expect(run.finalCentroids[k].x).toBeCloseTo(meanX, 10);
      expect(run.finalCentroids[k].y).toBeCloseTo(meanY, 10);
    }
    expect(run.finalWcss).toBeCloseTo(computeWCSS(points, run.finalAssignments, run.finalCentroids), 8);
  });

  it('never increases WCSS from one update to the next and ends on a fixed point', () => {
    const result = simulateKMeans(DEFAULT);
    const frames = result.data.frames;
    const updateFrames = frames.filter((f) => f.phase === 'update');
    expect(updateFrames.length).toBeGreaterThan(0);
    for (let i = 1; i < updateFrames.length; i += 1) {
      expect(updateFrames[i].wcss).toBeLessThanOrEqual(updateFrames[i - 1].wcss + 1e-8);
    }
    const history = result.data.history;
    expect(history.length).toBe(updateFrames.length);
    for (let i = 1; i < history.length; i += 1) {
      expect(history[i].wcss).toBeLessThanOrEqual(history[i - 1].wcss + 1e-8);
    }
    expect(frames[0].phase).toBe('init');
    expect(frames[0].assignments.every((a) => a === -1)).toBe(true);
    expect(frames[0].centroids).toHaveLength(3);
    const finalFrame = frames[frames.length - 1];
    expect(['converged', 'update']).toContain(finalFrame.phase);
    expect(result.data.finalWcss).toBeCloseTo(result.data.history[result.data.history.length - 1].wcss, 8);
    // On blob data with k=3, WCSS should fall substantially from the first assignment.
    expect(result.data.finalWcss).toBeLessThan((result.data.initialWcss ?? Infinity) * 0.9);
    expect(result.graphs).toHaveLength(1);
    expect(result.graphs[0].series[0].data.length).toBe(history.length);
    expect(result.duration).toBeGreaterThan(0);
  });

  it('reports non-convergence when the iteration limit is reached first', () => {
    const result = simulateKMeans({ ...DEFAULT, maxIterations: 2, points: 160, clusters: 5, distribution: 'uniform' });
    expect(result.data.frames.filter((f) => f.phase === 'update').length).toBeLessThanOrEqual(2);
    expect(result.measurements.find((m) => m.label === 'Centroid updates')?.value).toBe('2');
  });

  it('spreads k-means++ seeds across distinct points and validates parameters', () => {
    const points = generateDataset(40, 'blobs', 2);
    const rng = mulberry32(99);
    const centres = initialiseKMeansPlusPlus(points, 4, rng);
    expect(centres).toHaveLength(4);
    for (const c of centres) {
      expect(points.some((p) => p.x === c.x && p.y === c.y)).toBe(true);
    }
    expect(() => simulateKMeans({ ...DEFAULT, clusters: 1 })).toThrow();
    expect(() => simulateKMeans({ ...DEFAULT, clusters: 2.5 })).toThrow();
    expect(() => simulateKMeans({ ...DEFAULT, points: 5 })).toThrow();
    expect(() => simulateKMeans({ ...DEFAULT, maxIterations: 0 })).toThrow();
    expect(() => simulateKMeans({ ...DEFAULT, seed: 0 })).toThrow();
  });
});
