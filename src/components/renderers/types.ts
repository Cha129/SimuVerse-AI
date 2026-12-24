import type { ComponentType } from 'react';
import type { ParameterValues, SimulationResult } from '../../simulations/types';
import type { RegisteredSimulation } from '../../simulations/registry';

export interface RendererProps {
  meta: RegisteredSimulation;
  params: ParameterValues;
  result: SimulationResult;
  /** Simulation clock in seconds (or any unit); renderers wrap it by result.duration. */
  time: number;
  /** Manual K-means frame index when step mode is active. */
  frameOverride?: number | null;
  compact?: boolean;
}

export type SimulationRenderer = ComponentType<RendererProps>;

export function localTime(result: SimulationResult, time: number): number {
  const duration = result.duration > 0 ? result.duration : 1;
  return ((time % duration) + duration) % duration;
}
