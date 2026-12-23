import type { GraphSpec, Measurement, SimulationResult } from '../types';

export type KMeansDistribution = 'blobs' | 'uniform' | 'rings' | 'elongated';
export type KMeansInit = 'kmeans++' | 'random';

export interface KMeansParams {
  clusters: number;
  points: number;
  distribution: KMeansDistribution;
  initMethod: KMeansInit;
  maxIterations: number;
  seed: number;
}

export interface Point2 {
  x: number;
  y: number;
}

export interface KMeansFrame {
  index: number;
  iteration: number;
  phase: 'init' | 'assign' | 'update' | 'converged';
  centroids: Point2[];
  /** Cluster index per point; -1 means not yet assigned (initial frame). */
  assignments: number[];
  wcss: number;
  /** Distance each centroid moved during an update frame (0 otherwise). */
  moved: number[];
  changed: boolean;
}

export interface KMeansHistoryPoint {
  iteration: number;
  wcss: number;
}

export interface KMeansData {
  params: KMeansParams;
  points: Point2[];
  frames: KMeansFrame[];
  history: KMeansHistoryPoint[];
  finalCentroids: Point2[];
  finalAssignments: number[];
  initialWcss: number | null;
  finalWcss: number;
  converged: boolean;
  iterations: number;
  frameDuration: number;
  duration: number;
  domain: [number, number];
}

export interface KMeansResult extends SimulationResult {
  data: KMeansData;
}

const DOMAIN: [number, number] = [0, 10];

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function clampPoint(x: number, y: number, margin = 0.25): Point2 {
  return {
    x: Math.min(DOMAIN[1] - margin, Math.max(DOMAIN[0] + margin, x)),
    y: Math.min(DOMAIN[1] - margin, Math.max(DOMAIN[0] + margin, y)),
  };
}

/** Deterministic synthetic 2D datasets for clustering demonstrations. */
export function generateDataset(
  n: number,
  distribution: KMeansDistribution,
  seed: number,
): Point2[] {
  const rng = mulberry32(seed);
  const points: Point2[] = [];
  const blobCentres = [
    { x: 2.7, y: 2.8 },
    { x: 7.3, y: 2.5 },
    { x: 5.1, y: 7.2 },
  ];
  for (let i = 0; i < n; i += 1) {
    let x = 5;
    let y = 5;
    if (distribution === 'blobs') {
      const c = blobCentres[i % blobCentres.length];
      x = c.x + gaussian(rng) * 0.72;
      y = c.y + gaussian(rng) * 0.72;
    } else if (distribution === 'uniform') {
      x = 0.4 + rng() * 9.2;
      y = 0.4 + rng() * 9.2;
    } else if (distribution === 'rings') {
      const ring = rng() < 0.55 ? 1 : 0;
      const radius = (ring === 0 ? 1.9 : 3.9) + gaussian(rng) * 0.2;
      const angle = rng() * 2 * Math.PI;
      x = 5 + radius * Math.cos(angle);
      y = 5 + radius * Math.sin(angle);
    } else {
      // Two elongated, rotated clouds.
      const c = i % 2 === 0 ? { x: 3.1, y: 3.2 } : { x: 7.0, y: 6.6 };
      const u = gaussian(rng) * 1.55;
      const v = gaussian(rng) * 0.42;
      const angle = 0.5;
      x = c.x + u * Math.cos(angle) - v * Math.sin(angle);
      y = c.y + u * Math.sin(angle) + v * Math.cos(angle);
    }
    points.push(clampPoint(x, y));
  }
  return points;
}

function sqDist(a: Point2, b: Point2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

/** Index of the closest centroid, with deterministic lowest-index tie-breaking. */
export function nearestCentroid(point: Point2, centroids: Point2[]): number {
  let best = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < centroids.length; i += 1) {
    const d = sqDist(point, centroids[i]);
    if (d < bestDist - 1e-12) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

export function assignPoints(points: Point2[], centroids: Point2[]): { assignments: number[]; wcss: number } {
  const assignments: number[] = [];
  let wcss = 0;
  for (const point of points) {
    const c = nearestCentroid(point, centroids);
    assignments.push(c);
    wcss += sqDist(point, centroids[c]);
  }
  return { assignments, wcss };
}

export function computeWCSS(points: Point2[], assignments: number[], centroids: Point2[]): number {
  let wcss = 0;
  for (let i = 0; i < points.length; i += 1) {
    const c = assignments[i];
    if (c >= 0 && c < centroids.length) wcss += sqDist(points[i], centroids[c]);
  }
  return wcss;
}

/** Classical k-means++ seeding using squared distance to the nearest chosen centre. */
export function initialiseKMeansPlusPlus(points: Point2[], k: number, rng: () => number): Point2[] {
  const centres: Point2[] = [];
  const first = Math.floor(rng() * points.length);
  centres.push({ ...points[Math.min(first, points.length - 1)] });
  while (centres.length < k) {
    const weights = points.map((p) => {
      let d = Number.POSITIVE_INFINITY;
      for (const c of centres) d = Math.min(d, sqDist(p, c));
      return d;
    });
    const total = weights.reduce((sum, w) => sum + w, 0);
    if (!(total > 0)) {
      const idx = Math.floor(rng() * points.length);
      centres.push({ ...points[idx] });
      continue;
    }
    let target = rng() * total;
    let chosen = weights.length - 1;
    for (let i = 0; i < weights.length; i += 1) {
      target -= weights[i];
      if (target <= 0) {
        chosen = i;
        break;
      }
    }
    centres.push({ ...points[chosen] });
  }
  return centres;
}

export function initialiseRandom(points: Point2[], k: number, rng: () => number): Point2[] {
  const indices = points.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices.slice(0, k).map((i) => ({ ...points[i] }));
}

export interface KMeansRun {
  frames: KMeansFrame[];
  history: KMeansHistoryPoint[];
  finalCentroids: Point2[];
  finalAssignments: number[];
  finalWcss: number;
  initialWcss: number | null;
  converged: boolean;
  iterations: number;
}

/**
 * Actual Lloyd's algorithm with explicit frames:
 * initialise → [assign → update] until assignments stop changing or maxIterations.
 */
export function runKMeans(points: Point2[], k: number, initMethod: KMeansInit, maxIterations: number, seed: number): KMeansRun {
  if (points.length === 0) throw new RangeError('Dataset must contain at least one point.');
  if (!Number.isInteger(k) || k < 1 || k > points.length) throw new RangeError('k must be an integer between 1 and the number of points.');
  const rng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  let centroids = initMethod === 'kmeans++' ? initialiseKMeansPlusPlus(points, k, rng) : initialiseRandom(points, k, rng);

  const frames: KMeansFrame[] = [];
  const history: KMeansHistoryPoint[] = [];
  frames.push({
    index: 0,
    iteration: 0,
    phase: 'init',
    centroids: centroids.map((c) => ({ ...c })),
    assignments: points.map(() => -1),
    wcss: 0,
    moved: centroids.map(() => 0),
    changed: false,
  });

  let previousAssignments: number[] | null = null;
  let converged = false;
  let iterations = 0;
  let initialWcss: number | null = null;

  for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
    iterations = iteration;
    const { assignments, wcss } = assignPoints(points, centroids);
    const changed = previousAssignments === null || assignments.some((a, i) => a !== previousAssignments![i]);
    if (initialWcss === null) initialWcss = wcss;
    frames.push({
      index: frames.length,
      iteration,
      phase: 'assign',
      centroids: centroids.map((c) => ({ ...c })),
      assignments: [...assignments],
      wcss,
      moved: centroids.map(() => 0),
      changed,
    });
    if (!changed) {
      converged = true;
      // Mark the repeated assignment frame as the converged state.
      frames[frames.length - 1].phase = 'converged';
      break;
    }

    const sums = Array.from({ length: k }, () => ({ x: 0, y: 0, count: 0 }));
    for (let i = 0; i < points.length; i += 1) {
      const c = assignments[i];
      sums[c].x += points[i].x;
      sums[c].y += points[i].y;
      sums[c].count += 1;
    }
    const nextCentroids = sums.map((s, idx) =>
      s.count > 0 ? { x: s.x / s.count, y: s.y / s.count } : { ...centroids[idx] },
    );
    const moved = nextCentroids.map((c, idx) => Math.sqrt(sqDist(c, centroids[idx])));
    const updatedWcss = computeWCSS(points, assignments, nextCentroids);
    frames.push({
      index: frames.length,
      iteration,
      phase: 'update',
      centroids: nextCentroids.map((c) => ({ ...c })),
      assignments: [...assignments],
      wcss: updatedWcss,
      moved,
      changed: true,
    });
    history.push({ iteration, wcss: updatedWcss });
    centroids = nextCentroids;
    previousAssignments = assignments;
  }

  const lastFrame = frames[frames.length - 1];
  return {
    frames,
    history,
    finalCentroids: lastFrame.centroids.map((c) => ({ ...c })),
    finalAssignments: [...lastFrame.assignments],
    finalWcss: lastFrame.wcss,
    initialWcss,
    converged,
    iterations,
  };
}

function measurement(label: string, value: string, unit?: string, hint?: string, tone?: Measurement['tone']): Measurement {
  return { label, value, unit, hint, tone };
}

const DISTRIBUTION_LABELS: Record<KMeansDistribution, string> = {
  blobs: 'Gaussian blobs',
  uniform: 'Uniform square',
  rings: 'Concentric rings',
  elongated: 'Elongated clouds',
};

export function simulateKMeans(params: KMeansParams): KMeansResult {
  const k = Number(params.clusters);
  const n = Number(params.points);
  const seed = Number(params.seed);
  const maxIterations = Number(params.maxIterations);
  const distribution = String(params.distribution) as KMeansDistribution;
  const initMethod = String(params.initMethod) as KMeansInit;
  if (![k, n, seed, maxIterations].every(Number.isFinite)) throw new RangeError('K-means parameters must be finite.');
  if (!Number.isInteger(k) || k < 2 || k > 8) throw new RangeError('Number of clusters must be an integer between 2 and 8.');
  if (!Number.isInteger(n) || n < 10 || n > 400) throw new RangeError('Dataset size must be an integer between 10 and 400.');
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 60) throw new RangeError('Maximum iterations must be an integer between 1 and 60.');
  if (!Number.isInteger(seed) || seed < 1 || seed > 1000000) throw new RangeError('Seed must be an integer between 1 and 1,000,000.');
  if (!(distribution in DISTRIBUTION_LABELS)) throw new RangeError('Unsupported dataset distribution.');
  if (initMethod !== 'kmeans++' && initMethod !== 'random') throw new RangeError('Unsupported initialisation method.');
  if (k > n) throw new RangeError('Number of clusters cannot exceed the number of points.');

  const normalized: KMeansParams = { clusters: k, points: n, distribution, initMethod, maxIterations, seed };
  const points = generateDataset(n, distribution, seed);
  const run = runKMeans(points, k, initMethod, maxIterations, seed);
  const frameDuration = Math.min(0.55, Math.max(0.16, 10 / run.frames.length));
  const duration = run.frames.length * frameDuration;

  const reductionPct =
    run.initialWcss !== null && run.initialWcss > 0 ? ((run.initialWcss - run.finalWcss) / run.initialWcss) * 100 : 0;

  const graphs: GraphSpec[] = [
    {
      id: 'kmeans-wcss',
      title: 'Within-cluster sum of squares',
      description:
        'WCSS after each centroid update. Assignment and centroid-update steps never increase WCSS, so the curve is non-increasing and flattens as the clusters settle.',
      xLabel: 'Iteration',
      yLabel: 'WCSS',
      series: [{ name: 'WCSS', color: '#22D3EE', data: run.history.map((h) => ({ x: h.iteration, y: h.wcss })) }],
    },
  ];

  const measurements: Measurement[] = [
    measurement('Clusters k', String(k), '', 'Number of centroids maintained by Lloyd’s algorithm', 'accent'),
    measurement('Dataset size', String(n), 'points', `${DISTRIBUTION_LABELS[distribution]} · seed ${seed}`, 'neutral'),
    measurement('Centroid updates', String(run.history.length), '', `Iteration limit: ${maxIterations}`, 'violet'),
    measurement('Final WCSS', run.finalWcss.toFixed(2), '', 'Σ over points of squared distance to the assigned centroid', 'success'),
    measurement('WCSS reduction', `${reductionPct.toFixed(1)}`, '%', 'From the first assignment with the initial centroids to the final partition', 'success'),
    measurement('Converged', run.converged ? 'Yes' : 'No', '', run.converged ? 'Assignments stopped changing' : 'Stopped at the iteration limit before assignments stabilised', run.converged ? 'success' : 'warning'),
  ];

  const initLabel = initMethod === 'kmeans++' ? 'k-means++' : 'uniform random points';
  const summary = `K-means with k = ${k} on ${n} points (${DISTRIBUTION_LABELS[distribution].toLowerCase()}, ${initLabel} initialisation) ${run.converged ? `converged after ${run.iterations} iteration${run.iterations === 1 ? '' : 's'} because no assignment changed` : `stopped at the ${maxIterations}-iteration limit before assignments stabilised`}. WCSS moved from ${run.initialWcss === null ? '—' : run.initialWcss.toFixed(2)} after the first assignment to ${run.finalWcss.toFixed(2)} (${reductionPct.toFixed(1)}% reduction).`;

  const data: KMeansData = {
    params: normalized,
    points,
    frames: run.frames,
    history: run.history,
    finalCentroids: run.finalCentroids,
    finalAssignments: run.finalAssignments,
    initialWcss: run.initialWcss,
    finalWcss: run.finalWcss,
    converged: run.converged,
    iterations: run.iterations,
    frameDuration,
    duration,
    domain: DOMAIN,
  };

  return {
    measurements,
    graphs,
    summary,
    valid: true,
    duration,
    data,
  };
}
