import type { GraphSpec, Measurement, SeriesPoint, SimulationResult } from '../types';

export type LossId = 'quadratic' | 'double_well';

export interface GradientParams {
  lossFunction: LossId;
  learningRate: number;
  initialX: number;
  maxIterations: number;
}

export interface GradientPoint {
  iteration: number;
  x: number;
  loss: number;
  gradient: number;
}

export interface GradientRun {
  label: string;
  learningRate: number;
  points: GradientPoint[];
  converged: boolean;
  diverged: boolean;
  finalX: number;
  finalLoss: number;
  finalGradient: number;
  steps: number;
}

export interface LossDefinition {
  id: LossId;
  label: string;
  description: string;
  formula: string;
  gradientFormula: string;
  f: (x: number) => number;
  grad: (x: number) => number;
  minimizers: Array<{ x: number; y: number }>;
  xDomain: [number, number];
  referenceLearningRates: number[];
  stableLearningRateNote: string;
}

export interface GradientData {
  params: GradientParams;
  loss: LossDefinition;
  run: GradientRun;
  comparison: GradientRun[];
  curve: SeriesPoint[];
  xDomain: [number, number];
  yDomain: [number, number];
  duration: number;
}

export interface GradientResult extends SimulationResult {
  data: GradientData;
  run: GradientRun;
}

const LOSSES: Record<LossId, LossDefinition> = {
  quadratic: {
    id: 'quadratic',
    label: 'Quadratic bowl',
    description: 'f(x) = 0.5(x − 1)² + 0.25. Curvature is constant, so the update contracts by |1 − η| each step.',
    formula: 'f(x) = \\tfrac{1}{2}(x-1)^2 + 0.25',
    gradientFormula: "f'(x) = x - 1",
    f: (x) => 0.5 * (x - 1) ** 2 + 0.25,
    grad: (x) => x - 1,
    minimizers: [{ x: 1, y: 0.25 }],
    xDomain: [-5, 5],
    referenceLearningRates: [0.05, 0.3, 1.2],
    stableLearningRateNote: 'For this bowl f″ = 1, so gradient descent converges for 0 < η < 2.00. Values above 2 diverge; values just below 2 oscillate slowly.',
  },
  double_well: {
    id: 'double_well',
    label: 'Double well',
    description: 'f(x) = 0.25x⁴ − 0.5x². Two minima at x = ±1 with a barrier at x = 0; the initial position decides which basin captures the run.',
    formula: 'f(x) = \\tfrac{1}{4}x^4 - \\tfrac{1}{2}x^2',
    gradientFormula: "f'(x) = x^3 - x",
    f: (x) => 0.25 * x ** 4 - 0.5 * x ** 2,
    grad: (x) => x ** 3 - x,
    minimizers: [
      { x: -1, y: -0.25 },
      { x: 1, y: -0.25 },
    ],
    xDomain: [-2.5, 2.5],
    referenceLearningRates: [0.05, 0.2, 0.8],
    stableLearningRateNote: 'Near a minimum of the double well f″ = 2, so the local stability limit is about η < 1.00. Larger steps can jump across the barrier at x = 0.',
  },
};

export function getLoss(id: LossId): LossDefinition {
  const loss = LOSSES[id];
  if (!loss) throw new RangeError(`Unsupported loss function "${String(id)}".`);
  return loss;
}

const CONVERGENCE_TOLERANCE = 1e-4;
const DIVERGENCE_LIMIT = 12;
const LOSS_LIMIT = 1e8;

/**
 * Runs deterministic gradient descent xₖ₊₁ = xₖ − η f′(xₖ) on a 1D loss.
 * The update uses the analytic gradient of the selected loss function.
 */
export function runGradientDescent(
  params: Pick<GradientParams, 'lossFunction' | 'initialX' | 'maxIterations'> & { learningRate: number },
  label?: string,
): GradientRun {
  const loss = getLoss(params.lossFunction);
  const eta = params.learningRate;
  const maxIterations = Math.max(1, Math.floor(params.maxIterations));
  if (![eta, params.initialX].every(Number.isFinite)) throw new RangeError('Gradient descent parameters must be finite.');
  if (eta <= 0) throw new RangeError('Learning rate must be positive.');
  const points: GradientPoint[] = [];
  let x = params.initialX;
  let diverged = false;
  let converged = false;
  let gradient = loss.grad(x);
  let lossValue = loss.f(x);
  points.push({ iteration: 0, x, loss: lossValue, gradient });
  const convergedAtStart = Math.abs(gradient) < CONVERGENCE_TOLERANCE;

  for (let i = 1; i <= maxIterations && !convergedAtStart; i += 1) {
    x = x - eta * gradient;
    gradient = loss.grad(x);
    lossValue = loss.f(x);
    if (!Number.isFinite(x) || !Number.isFinite(lossValue) || !Number.isFinite(gradient)) {
      diverged = true;
      break;
    }
    if (Math.abs(x) > DIVERGENCE_LIMIT || Math.abs(lossValue) > LOSS_LIMIT) {
      diverged = true;
      break;
    }
    points.push({ iteration: i, x, loss: lossValue, gradient });
    if (Math.abs(gradient) < CONVERGENCE_TOLERANCE) {
      converged = true;
      break;
    }
  }
  if (convergedAtStart) converged = true;
  const last = points[points.length - 1];
  return {
    label: label ?? 'Current run',
    learningRate: eta,
    points,
    converged: converged && !diverged,
    diverged,
    finalX: last.x,
    finalLoss: last.loss,
    finalGradient: last.gradient,
    steps: points.length - 1,
  };
}

function quantile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const index = Math.min(values.length - 1, Math.max(0, q * (values.length - 1)));
  const lo = Math.floor(index);
  const hi = Math.ceil(index);
  return values[lo] + (values[hi] - values[lo]) * (index - lo);
}

function measurement(
  label: string,
  value: string,
  unit?: string,
  hint?: string,
  tone?: Measurement['tone'],
): Measurement {
  return { label, value, unit, hint, tone };
}

export function simulateGradient(params: GradientParams): GradientResult {
  const lossFunction = String(params.lossFunction) as LossId;
  const loss = getLoss(lossFunction);
  const eta = Number(params.learningRate);
  const initialX = Number(params.initialX);
  const maxIterations = Number(params.maxIterations);
  if (![eta, initialX, maxIterations].every(Number.isFinite)) throw new RangeError('Gradient descent parameters must be finite.');
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 500) {
    throw new RangeError('Maximum iterations must be an integer between 1 and 500.');
  }
  if (eta <= 0 || eta > 25) throw new RangeError('Learning rate must lie between 0 and 25.');

  const normalized: GradientParams = { lossFunction, learningRate: eta, initialX, maxIterations };
  const run = runGradientDescent(normalized, 'Current run');
  const comparison = loss.referenceLearningRates.map((lr) =>
    runGradientDescent({ ...normalized, learningRate: lr }, `η = ${lr.toFixed(2)}`),
  );

  const [xLo, xHi] = loss.xDomain;
  const curveCount = 320;
  const curve: SeriesPoint[] = [];
  for (let i = 0; i < curveCount; i += 1) {
    const x = xLo + (i / (curveCount - 1)) * (xHi - xLo);
    curve.push({ x, y: loss.f(x) });
  }

  // Readable vertical window: curve values plus in-domain path points, with outlier clipping.
  const yCandidates = curve.map((p) => p.y).concat(
    run.points.filter((p) => p.x >= xLo && p.x <= xHi && p.loss <= 60).map((p) => p.loss),
  );
  yCandidates.sort((a, b) => a - b);
  let yLo = Math.min(quantile(yCandidates, 0.01), ...loss.minimizers.map((m) => m.y));
  let yHi = quantile(yCandidates, 0.985);
  if (yHi - yLo < 1e-6) yHi = yLo + 1;
  const pad = 0.09 * (yHi - yLo);
  yLo -= pad;
  yHi += pad;
  const yDomain: [number, number] = [yLo, yHi];

  const graphCap = Math.max(10, yHi * 1.5);
  const lossSeries = (r: GradientRun): SeriesPoint[] =>
    r.points
      .filter((p) => Number.isFinite(p.loss) && p.loss <= graphCap)
      .map((p) => ({ x: p.iteration, y: p.loss }));
  const graphs: GraphSpec[] = [
    {
      id: 'gradient-loss',
      title: 'Loss vs iteration',
      description:
        'Loss after each actual gradient-descent update. A curve that stops early either met the convergence test (|f′| < 10⁻⁴) or left the plotted range.',
      xLabel: 'Iteration k',
      yLabel: 'Loss f(xₖ)',
      series: [{ name: 'Current run', color: '#22D3EE', data: lossSeries(run) }],
    },
    {
      id: 'gradient-comparison',
      title: 'Learning-rate comparison',
      description: 'Three fixed learning rates from the same starting point and loss function. Larger rates can converge faster, oscillate, or leave the plotted range.',
      xLabel: 'Iteration k',
      yLabel: 'Loss f(xₖ)',
      yCap: graphCap,
      series: comparison.map((r, i) => ({
        name: r.label,
        color: ['#22D3EE', '#8B5CF6', '#34D399'][i % 3],
        data: lossSeries(r),
      })),
    },
  ];

  const outcome = run.diverged ? 'Diverged' : run.converged ? 'Converged' : 'Iteration limit';
  const outcomeTone: Measurement['tone'] = run.diverged ? 'warning' : run.converged ? 'success' : 'violet';
  const minimizer = loss.minimizers.reduce((best, m) => (Math.abs(m.x - run.finalX) < Math.abs(best.x - run.finalX) ? m : best), loss.minimizers[0]);

  const measurements: Measurement[] = [
    measurement('Outcome', outcome, '', run.diverged ? 'Iterates left the tracked range: |x| > 12 or loss > 10⁸' : run.converged ? 'Stopped when |f′(x)| < 10⁻⁴' : `Stopped at the ${maxIterations}-iteration limit`, outcomeTone),
    measurement('Learning rate η', eta.toFixed(3), '', 'Step size in xₖ₊₁ = xₖ − η f′(xₖ)', 'accent'),
    measurement('Iterations run', String(run.steps), '', `Maximum allowed: ${maxIterations}`, 'neutral'),
    measurement('Final position x', run.diverged ? 'Unbounded' : run.finalX.toFixed(4), '', run.diverged ? 'Last finite iterate before the run was stopped' : `Nearest minimum at x = ${minimizer.x}; f = ${minimizer.y}`, 'violet'),
    measurement('Final loss f(x)', run.diverged ? 'Unbounded' : run.finalLoss.toFixed(4), '', 'Loss at the last finite iterate', run.diverged ? 'warning' : 'success'),
    measurement('Final gradient f′(x)', run.diverged ? 'Growing' : run.finalGradient.toFixed(4), '', 'Slope of the loss at the final iterate', run.diverged ? 'warning' : 'neutral'),
  ];

  let summary: string;
  if (run.diverged) {
    summary = `Started at x = ${initialX.toFixed(3)} with η = ${eta.toFixed(3)} on the ${loss.label.toLowerCase()}. After ${run.steps} valid step${run.steps === 1 ? '' : 's'} the iterates left the tracked range (last finite x = ${run.finalX.toFixed(3)}), so the algorithm diverged instead of converging. ${loss.stableLearningRateNote}`;
  } else if (run.converged) {
    summary = `Started at x = ${initialX.toFixed(3)} with η = ${eta.toFixed(3)} on the ${loss.label.toLowerCase()}. The run met the tolerance |f′(x)| < 10⁻⁴ after ${run.steps} iteration${run.steps === 1 ? '' : 's'}, reaching x = ${run.finalX.toFixed(4)} with loss ${run.finalLoss.toFixed(4)}. ${loss.stableLearningRateNote}`;
  } else {
    summary = `Started at x = ${initialX.toFixed(3)} with η = ${eta.toFixed(3)} on the ${loss.label.toLowerCase()}. After the full ${maxIterations} iterations the gradient is still ${run.finalGradient.toFixed(4)} at x = ${run.finalX.toFixed(4)} (loss ${run.finalLoss.toFixed(4)}). The run has not yet met the convergence tolerance. ${loss.stableLearningRateNote}`;
  }

  const duration = Math.min(11, Math.max(3, run.points.length * 0.22));
  const data: GradientData = {
    params: normalized,
    loss,
    run,
    comparison,
    curve,
    xDomain: [xLo, xHi],
    yDomain,
    duration,
  };

  return {
    measurements,
    graphs,
    summary,
    valid: true,
    duration,
    data,
    run,
  };
}
