import type { SimulationMeta } from '../types';
import { simulateGradient, type LossId } from './engine';

export const gradientMeta: SimulationMeta = {
  id: 'gradient_descent',
  title: 'Gradient Descent',
  shortTitle: 'Gradient Descent',
  tagline: 'One update rule. Three very different fates.',
  description:
    'Watch gradient descent walk down a real loss landscape. Change the learning rate and starting point to see slow convergence, fast convergence, overshoot and divergence.',
  category: 'artificial-intelligence',
  difficulty: 'intermediate',
  tags: ['Optimisation', 'Learning rate', 'Gradients', 'Machine learning'],
  icon: 'TrendingDown',
  playbackMode: 'progress',
  previewAt: 0.72,
  parameters: [
    {
      key: 'lossFunction',
      label: 'Loss function',
      description: 'The 1D objective being minimised. Its analytic derivative drives every update.',
      kind: 'select',
      default: 'quadratic',
      options: [
        { label: 'Quadratic bowl: ½(x − 1)² + 0.25', value: 'quadratic' },
        { label: 'Double well: ¼x⁴ − ½x²', value: 'double_well' },
      ],
      derived: (p) =>
        p.lossFunction === 'double_well'
          ? 'f′(x) = x³ − x; local stability limit η < 1.00 near each minimum'
          : 'f′(x) = x − 1; convergence for 0 < η < 2.00',
    },
    {
      key: 'learningRate',
      label: 'Learning rate η',
      description: 'Step-size multiplier. The update is x ← x − η f′(x). Too small is slow; too large overshoots, oscillates or diverges.',
      kind: 'slider',
      min: 0.01,
      max: 2.5,
      step: 0.01,
      default: 0.3,
      precision: 2,
      derived: (p) => {
        const eta = Number(p.learningRate);
        if (p.lossFunction === 'double_well') {
          if (eta >= 1) return 'Likely to oscillate or diverge near a minimum (local limit ≈ 1.00)';
          if (eta >= 0.5) return 'Large steps: may overshoot or jump between wells';
          return 'Small steps: stable near either minimum';
        }
        if (eta >= 2) return 'Above 2.00: diverges for the quadratic bowl';
        if (eta >= 1) return 'Between 1 and 2: oscillates toward the minimum';
        return 'Below 1: monotonic convergence (slow if η ≪ 1)';
      },
    },
    {
      key: 'initialX',
      label: 'Starting position x₀',
      description: 'Where the first iterate begins. On the double well, the sign of x₀ selects the basin unless a large step crosses the barrier.',
      kind: 'slider',
      min: -3,
      max: 3,
      step: 0.05,
      default: -1,
      precision: 2,
    },
    {
      key: 'maxIterations',
      label: 'Maximum iterations',
      description: 'Upper bound on updates. The run stops earlier once |f′(x)| < 10⁻⁴.',
      kind: 'slider',
      min: 5,
      max: 100,
      step: 1,
      default: 30,
      integer: true,
      precision: 0,
    },
  ],
  presets: [
    { id: 'stable', label: 'Stable η = 0.30', description: 'Smooth, monotone convergence in roughly 20 steps.', values: { lossFunction: 'quadratic', learningRate: 0.3, initialX: -1, maxIterations: 30 } },
    { id: 'slow', label: 'Slow η = 0.05', description: 'Each step removes only 5% of the distance to the minimum.', values: { lossFunction: 'quadratic', learningRate: 0.05, initialX: -1, maxIterations: 40 } },
    { id: 'overshoot', label: 'Overshoot η = 1.20', description: 'The iterates zigzag across the minimum but still converge.', values: { lossFunction: 'quadratic', learningRate: 1.2, initialX: -1, maxIterations: 30 } },
    { id: 'diverge', label: 'Diverge η = 2.10', description: 'Above the stability limit of 2; the loss grows without bound.', values: { lossFunction: 'quadratic', learningRate: 2.1, initialX: -1.2, maxIterations: 25 } },
    { id: 'double-left', label: 'Double well · η = 0.20', description: 'Starts at −1.6 and settles in the left minimum.', values: { lossFunction: 'double_well', learningRate: 0.2, initialX: -1.6, maxIterations: 30 } },
    { id: 'double-jump', label: 'Double well · η = 0.80', description: 'A large step vaults the barrier at x = 0 and lands near the other minimum.', values: { lossFunction: 'double_well', learningRate: 0.8, initialX: -1.6, maxIterations: 30 } },
  ],
  defaultParams: { lossFunction: 'quadratic', learningRate: 0.3, initialX: -1, maxIterations: 30 },
  compare: {
    enabled: true,
    aLabel: 'Configuration A',
    bLabel: 'Configuration B',
    defaultB: { learningRate: 1.2 },
    note: 'The default pair compares a stable learning rate (0.30) with an overshooting one (1.20) on the same quadratic bowl.',
  },
  learning: {
    overview:
      'Gradient descent is the workhorse of machine-learning optimisation. Starting from a guess x₀, it repeatedly steps opposite to the gradient of a loss function: xₖ₊₁ = xₖ − η f′(xₖ). The learning rate η controls the step size. On a simple quadratic bowl, the error is multiplied by |1 − η f″| at every step, so convergence depends on how η compares with the curvature: small η is slow, η between 1/f″ and 2/f″ oscillates while shrinking, and η above 2/f″ makes the iterates grow without bound. On a non-convex double well, the path can also settle into a local minimum or, with a large enough step, jump across the barrier into the other basin.',
    objectives: [
      'Apply the gradient-descent update by hand and verify the next iterate shown by the simulation.',
      'Explain what the learning rate controls and why the same η can converge on one landscape and diverge on another.',
      'Compare monotone convergence, oscillatory overshoot and divergence using the loss-vs-iteration graph.',
      'Describe how initialisation and non-convexity lead to different local minima on the double well.',
    ],
    assumptions: [
      'The optimisation variable is one-dimensional and the gradient is computed analytically, not estimated.',
      'The loss functions are noise-free and deterministic; there is no stochastic sampling or momentum.',
      'Convergence is declared when |f′(x)| < 10⁻⁴. A run that reaches the iteration limit without meeting that tolerance is reported separately from convergence and divergence.',
      'A run is marked diverged when an iterate exceeds |x| = 12 or |f(x)| = 10⁸, or becomes non-finite.',
      'The learning-rate comparison uses fixed reference rates (0.05, 0.30, 1.20 for the quadratic bowl) from the same starting point and iteration count.',
    ],
    formulas: [
      {
        label: 'Gradient-descent update',
        latex: 'x_{k+1} = x_k - \\eta\\, f\'(x_k)',
        note: 'η > 0 is the learning rate; the negative sign moves downhill.',
      },
      {
        label: 'Quadratic bowl',
        latex: 'f(x) = \\tfrac{1}{2}(x-1)^2 + 0.25, \\qquad f\'(x) = x - 1',
        note: 'Minimum at x = 1. The error contracts by the factor |1 − η| each step.',
      },
      {
        label: 'Double well',
        latex: 'f(x) = \\tfrac{1}{4}x^4 - \\tfrac{1}{2}x^2, \\qquad f\'(x) = x^3 - x',
        note: 'Minima at x = ±1 (f = −0.25) with a local maximum at x = 0.',
      },
      {
        label: 'Local convergence condition',
        latex: '0 < \\eta\\, f\'\'(x^*) < 2',
        note: 'On the quadratic bowl f″ = 1, giving 0 < η < 2. Near a double-well minimum f″ = 2, giving η < 1.',
      },
      {
        label: 'Contraction per step (quadratic)',
        latex: '|x_{k+1} - x^*| = |1 - \\eta|\\,|x_k - x^*|',
        note: 'For 1 < η < 2 the sign alternates (overshoot) while the magnitude still shrinks.',
      },
    ],
    misconceptions: [
      { myth: 'A larger learning rate always reaches the minimum faster.', truth: 'Up to a point a larger η speeds up convergence, but beyond 1/f″ the iterates overshoot; at or above 2/f″ the error grows and the run diverges. There is an optimal range, not a monotone “bigger is better” rule.' },
      { myth: 'If the gradient is zero, the point must be the global minimum.', truth: 'A zero gradient only means a stationary point. On the double well, x = 0 is a local maximum with f′(0) = 0; gradient descent starting near it can roll into either minimum or, with a poorly chosen step, move away.' },
      { myth: 'Divergence means the loss function is wrong.', truth: 'Divergence usually means the step size is too large for the local curvature. The same loss converges with a smaller η; the instability is in the update rule, not the landscape.' },
      { myth: 'The learning rate that works for one problem works for every problem.', truth: 'Stability depends on the product η·f″. The quadratic bowl tolerates η < 2, while the double well tolerates only η < 1 near its minima because its curvature there is twice as large.' },
      { myth: 'Gradient descent always finds the lowest possible loss on a non-convex problem.', truth: 'It follows the local slope from the starting point. On the double well both minima have the same loss here, but in general the basin reached depends on initialisation and step size, and local minima need not be global.' },
    ],
    realWorld: [
      'Neural networks are trained by variants of gradient descent (SGD, Adam, RMSProp) that estimate gradients from mini-batches of data.',
      'Learning-rate schedules start with a larger step for fast progress and reduce it later to settle into a minimum without overshooting.',
      'Physics and engineering use gradient-based optimisers for inverse problems, shape design and calibration of models to measurements.',
      'The same overshoot-versus-stability trade-off appears in control systems and numerical integration: step size must respect the fastest timescale (curvature) of the problem.',
    ],
    challenge:
      'Keep the quadratic bowl and x₀ = −1. Find the largest η (to two decimals) that still converges within 30 iterations, and the smallest η that diverges. Then switch to the double well with x₀ = −1.6 and find a learning rate that crosses from the left basin to the right one.',
    predictionQuestion:
      'On the quadratic bowl with x₀ = −1, what happens to the iterates when η = 1.20: monotone convergence, oscillating convergence, or divergence? What about η = 2.10?',
  },
  compute: (params) =>
    simulateGradient({
      lossFunction: String(params.lossFunction) as LossId,
      learningRate: Number(params.learningRate),
      initialX: Number(params.initialX),
      maxIterations: Number(params.maxIterations),
    }),
};
