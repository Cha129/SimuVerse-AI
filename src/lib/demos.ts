import type { Difficulty, ParameterValues } from '../simulations/types';
import type { DemoTourId } from './demoTypes';

export interface DemoLaunchState {
  tour?: DemoTourId;
  params?: ParameterValues;
  a?: ParameterValues;
  b?: ParameterValues;
  difficulty?: Difficulty;
  title?: string;
  aLabel?: string;
  bLabel?: string;
}

export interface DemoDefinition {
  id: DemoTourId;
  order: number;
  subject: 'Physics' | 'Mathematics' | 'Artificial Intelligence';
  title: string;
  subtitle: string;
  description: string;
  to: string;
  launchLabel: string;
  state: DemoLaunchState;
  whatToNotice: string[];
  whyItMatters: string;
}

export const DEMOS: DemoDefinition[] = [
  {
    id: 'physics',
    order: 1,
    subject: 'Physics',
    title: 'Pendulum: Earth vs Moon',
    subtitle: 'Same pendulum, two gravitational fields',
    description:
      'Launch a synchronised comparison of a 2 m pendulum released from 15° on Earth and on the Moon. Watch the lunar copy lag until both clocks are side by side, then read the measured period ratio against √(g_Earth/g_Moon).',
    to: '/compare/simple_pendulum',
    launchLabel: 'Launch Physics demo',
    state: {
      tour: 'physics',
      a: { length: 2, gravity: 9.81, initialAngle: 15, mass: 1, damping: 0 },
      b: { length: 2, gravity: 1.62, initialAngle: 15, mass: 1, damping: 0 },
      difficulty: 'beginner',
      aLabel: 'Earth',
      bLabel: 'Moon',
    },
    whatToNotice: [
      'Both pendulums share one clock. The Earth pendulum completes several swings while the Moon pendulum completes one.',
      'The measured period ratio is close to √(9.81 / 1.62) ≈ 2.46, not 6 — the period scales with 1/√g.',
      'The nonlinear amplitude correction is the same on both sides because length and release angle match.',
    ],
    whyItMatters:
      'The same numerical engine, seeded with two environments, turns a textbook proportionality into a visible, measurable difference.',
  },
  {
    id: 'mathematics',
    order: 2,
    subject: 'Mathematics',
    title: 'A matrix that bends the grid',
    subtitle: 'Linear algebra you can see and drag',
    description:
      'Open a live 2×2 matrix that shears the plane while preserving area. Edit any entry and watch the coordinate grid, the basis vectors, the unit square and the determinant respond immediately.',
    to: '/lab/matrix_transformations',
    launchLabel: 'Launch Mathematics demo',
    state: {
      tour: 'mathematics',
      params: { a: 1, b: 1, c: 0, d: 1 },
      difficulty: 'intermediate',
      title: 'A shear that preserves area',
    },
    whatToNotice: [
      'The cyan and violet arrows are the columns of the matrix: where e₁ and e₂ land.',
      'The determinant is 1, so the transformed unit square has the same area even though its shape has changed.',
      'The repeated eigenvalue 1 leaves the x-axis fixed — the dashed eigenvector line — while vertical lines slant to the right.',
    ],
    whyItMatters:
      'Every rotation, reflection, scale and shear in computer graphics is this same object. Seeing columns, determinant and eigenvectors together replaces memorised rules with geometric intuition.',
  },
  {
    id: 'ai',
    order: 3,
    subject: 'Artificial Intelligence',
    title: 'Gradient descent: stable vs overshoot',
    subtitle: 'One update rule, two learning rates',
    description:
      'Compare η = 0.30 with η = 1.20 from the same starting point on a real quadratic loss. The stable rate glides monotonically downhill; the larger rate zigzags across the minimum yet still converges because 1 < η < 2.',
    to: '/compare/gradient_descent',
    launchLabel: 'Launch AI demo',
    state: {
      tour: 'ai',
      a: { lossFunction: 'quadratic', learningRate: 0.3, initialX: -1, maxIterations: 40 },
      b: { lossFunction: 'quadratic', learningRate: 1.2, initialX: -1, maxIterations: 40 },
      difficulty: 'intermediate',
      aLabel: 'Stable η = 0.30',
      bLabel: 'Overshoot η = 1.20',
    },
    whatToNotice: [
      'Both runs use xₖ₊₁ = xₖ − η f′(xₖ) with the analytic gradient f′(x) = x − 1.',
      'The stable side moves straight to x = 1. The overshoot side lands at 1.4, then 0.92, then 1.016 — alternating around the minimum.',
      'Raise the right-hand η to 2.10 and restart: the run now diverges. The stability limit is 0 < η < 2, set by the curvature.',
    ],
    whyItMatters:
      'Learning rate is the most important hyperparameter in deep learning. This side-by-side shows why “larger step = faster” fails and why stability depends on curvature.',
  },
];

export function getDemo(id: DemoTourId | undefined): DemoDefinition | undefined {
  return DEMOS.find((d) => d.id === id);
}

export function nextDemoId(id: DemoTourId): DemoTourId | null {
  const index = DEMOS.findIndex((d) => d.id === id);
  if (index < 0 || index >= DEMOS.length - 1) return null;
  return DEMOS[index + 1].id;
}

export function demoLaunchPath(demo: DemoDefinition): string {
  return demo.to;
}
