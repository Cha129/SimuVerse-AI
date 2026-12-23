import type { z } from 'zod';
import type { CategoryId, Difficulty, ParameterValues, SimulationMeta } from './types';
import { buildParamSchema } from '../lib/validation';
import { pendulumMeta } from './simplePendulum/meta';
import { waveMeta } from './waveInterference/meta';
import { orbitalMeta } from './orbitalMechanics/meta';
import { matrixMeta } from './matrixTransformations/meta';
import { functionMeta } from './functionExplorer/meta';
import { gradientMeta } from './gradientDescent/meta';
import { kmeansMeta } from './kmeansClustering/meta';

export interface RegisteredSimulation extends SimulationMeta {
  schema: z.ZodType<ParameterValues>;
}

const metas: SimulationMeta[] = [
  pendulumMeta,
  waveMeta,
  orbitalMeta,
  matrixMeta,
  functionMeta,
  gradientMeta,
  kmeansMeta,
];

/** The single source of truth for implemented simulations. */
export const simulations: RegisteredSimulation[] = metas.map((meta) => ({
  ...meta,
  schema: buildParamSchema(meta),
}));

export function getSimulation(id: string | undefined | null): RegisteredSimulation | undefined {
  if (!id) return undefined;
  return simulations.find((sim) => sim.id === id);
}

export interface CategoryInfo {
  id: CategoryId;
  label: string;
  blurb: string;
  icon: string;
}

export const CATEGORIES: CategoryInfo[] = [
  { id: 'physics', label: 'Physics', blurb: 'Mechanics, waves and gravity', icon: 'Atom' },
  { id: 'mathematics', label: 'Mathematics', blurb: 'Linear algebra and calculus', icon: 'Sigma' },
  { id: 'artificial-intelligence', label: 'Artificial Intelligence', blurb: 'Optimisation and clustering', icon: 'BrainCircuit' },
  { id: 'computer-science', label: 'Computer Science', blurb: 'Algorithms and systems', icon: 'Binary' },
  { id: 'chemistry', label: 'Chemistry', blurb: 'Molecules and reactions', icon: 'FlaskConical' },
];

export function categoryLabel(id: CategoryId): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

export function simulationsByCategory(id: CategoryId): RegisteredSimulation[] {
  return simulations.filter((sim) => sim.category === id);
}

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

export const ALL_DIFFICULTIES: Difficulty[] = ['beginner', 'intermediate', 'advanced'];

export function countByCategory(): Record<CategoryId, number> {
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c.id, 0])) as Record<CategoryId, number>;
  for (const sim of simulations) counts[sim.category] += 1;
  return counts;
}
