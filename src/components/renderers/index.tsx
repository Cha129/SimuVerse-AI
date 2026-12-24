import type { SimulationRenderer, RendererProps } from './types';
import { PendulumRenderer } from './PendulumRenderer';
import { WaveRenderer } from './WaveRenderer';
import { OrbitalRenderer } from './OrbitalRenderer';
import { MatrixRenderer } from './MatrixRenderer';
import { FunctionRenderer } from './FunctionRenderer';
import { GradientRenderer } from './GradientRenderer';
import { KMeansRenderer } from './KMeansRenderer';

export const RENDERERS: Record<string, SimulationRenderer> = {
  simple_pendulum: PendulumRenderer,
  wave_interference: WaveRenderer,
  orbital_mechanics: OrbitalRenderer,
  matrix_transformations: MatrixRenderer,
  function_explorer: FunctionRenderer,
  gradient_descent: GradientRenderer,
  kmeans_clustering: KMeansRenderer,
};

export function SimulationRendererHost(props: RendererProps) {
  const Renderer = RENDERERS[props.meta.id];
  if (!Renderer) {
    return (
      <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted">
        No renderer is registered for this simulation.
      </div>
    );
  }
  return <Renderer {...props} />;
}

export type { RendererProps };
