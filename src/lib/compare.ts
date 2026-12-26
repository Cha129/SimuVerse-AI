import type { ParameterValues, SimulationResult } from '../simulations/types';
import type { RegisteredSimulation } from '../simulations/registry';
import { circularSpeed } from '../simulations/orbitalMechanics/engine';

export interface CompareSummary {
  headline: string;
  bullets: string[];
}

function measurement(res: SimulationResult, label: string) {
  return res.measurements.find((m) => m.label === label);
}

function numeric(res: SimulationResult, label: string): number | null {
  const m = measurement(res, label);
  if (!m) return null;
  const value = Number.parseFloat(m.value.replace(/,/g, ''));
  return Number.isFinite(value) ? value : null;
}

function text(res: SimulationResult, label: string): string {
  const m = measurement(res, label);
  return m ? `${m.value}${m.unit ? ' ' + m.unit : ''}` : '—';
}

function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1e6 || (Math.abs(value) > 0 && Math.abs(value) < 0.001)) return value.toExponential(2);
  return value.toFixed(digits);
}

function p(params: ParameterValues, key: string): number {
  return Number(params[key]);
}

/**
 * Produces a concise, deterministic comparison grounded in the same computed
 * measurements shown on the page. No AI call is needed, so it always works in
 * offline Demo Mode.
 */
export function compareResults(
  meta: RegisteredSimulation,
  a: ParameterValues,
  b: ParameterValues,
  resA: SimulationResult,
  resB: SimulationResult,
): CompareSummary {
  switch (meta.id) {
    case 'simple_pendulum': {
      const tA = numeric(resA, 'Measured period');
      const tB = numeric(resB, 'Measured period');
      const t0A = 2 * Math.PI * Math.sqrt(p(a, 'length') / p(a, 'gravity'));
      const t0B = 2 * Math.PI * Math.sqrt(p(b, 'length') / p(b, 'gravity'));
      const bullets: string[] = [];
      let headline = `Measured period: A = ${text(resA, 'Measured period')}, B = ${text(resB, 'Measured period')}.`;
      if (tA && tB) {
        const ratio = tB / tA;
        headline += ` B’s period is ${fmt(ratio, 3)}× A’s.`;
        bullets.push(
          `The measured period ratio (B/A) is ${fmt(ratio, 3)}. The small-angle estimate 2π√(L/g) for the same two settings gives ${fmt(t0A, 3)} s vs ${fmt(t0B, 3)} s, a ratio of ${fmt(t0B / t0A, 3)}.`,
        );
        const sameLength = a.length === b.length;
        const sameAngle = a.initialAngle === b.initialAngle;
        const sameGravity = a.gravity === b.gravity;
        const dampA = p(a, 'damping');
        const dampB = p(b, 'damping');
        if (sameLength && sameGravity && !sameAngle && dampA === 0 && dampB === 0) {
          bullets.push('Length and gravity match and there is no damping. The nonlinear period lengthens with release angle.');
        } else if (sameLength && sameAngle && !sameGravity && dampA === 0 && dampB === 0) {
          bullets.push(`Length and release angle match and there is no damping. At fixed amplitude, T ∝ 1/√g, giving a period ratio √(g_A/g_B) = ${fmt(Math.sqrt(p(a, 'gravity') / p(b, 'gravity')), 3)}.`);
        } else {
          bullets.push('The undamped period increases with length and release angle and decreases with gravity. The small-angle estimate does not account for finite release angle or damping.');
        }
        if (dampA !== dampB) {
          bullets.push(`Damping differs: ${fmt(dampA, 2)} s⁻¹ (A) vs ${fmt(dampB, 2)} s⁻¹ (B). Energy retained after the run is ${text(resA, 'Energy retained')} for A and ${text(resB, 'Energy retained')} for B.`);
        }
        bullets.push(`Undamped nonlinear amplitude correction: ${text(resA, 'Amplitude correction')} for A and ${text(resB, 'Amplitude correction')} for B. It compares the undamped nonlinear model with the small-angle estimate, not the measured period of a damped run.`);
      }
      return { headline, bullets };
    }

    case 'wave_interference': {
      const a1 = text(resA, 'Resultant amplitude');
      const a2 = text(resB, 'Resultant amplitude');
      const ampA = numeric(resA, 'Resultant amplitude');
      const ampB = numeric(resB, 'Resultant amplitude');
      const bullets: string[] = [];
      let headline = `Resultant amplitude: A = ${a1}, B = ${a2}.`;
      if (ampA !== null && ampB !== null) {
        headline += ` The difference (B − A) is ${fmt(ampB - ampA, 2)} m.`;
      }
      bullets.push(`Phase difference is ${text(resA, 'Phase difference')} in A and ${text(resB, 'Phase difference')} in B. With equal frequencies, A = √(a₁² + a₂² + 2a₁a₂ cos φ). Complete cancellation additionally requires equal amplitudes.`);
      bullets.push(`Wavelengths: A has λ₁ = ${text(resA, 'Wavelength 1')} and λ₂ = ${text(resA, 'Wavelength 2')}; B has λ₁ = ${text(resB, 'Wavelength 1')} and λ₂ = ${text(resB, 'Wavelength 2')}. These are derived from the same relation λ = v/f shown by the wave speed ${text(resA, 'Wave speed')} (A) and ${text(resB, 'Wave speed')} (B).`);
      if (ampA === null || ampB === null) {
        bullets.push('At least one side has unequal frequencies, so the relative phase drifts and the envelope beats at |f₁ − f₂| instead of settling to a single resultant amplitude.');
      }
      bullets.push(`Engine summaries — A: ${resA.summary} B: ${resB.summary}`);
      return { headline, bullets: bullets.slice(0, 4) };
    }

    case 'orbital_mechanics': {
      const eA = numeric(resA, 'Eccentricity');
      const eB = numeric(resB, 'Eccentricity');
      const bullets: string[] = [];
      const headline = `Orbit class: A = ${text(resA, 'Orbit class')} (e = ${fmt(eA ?? 0, 3)}), B = ${text(resB, 'Orbit class')} (e = ${fmt(eB ?? 0, 3)}).`;
      const vcA = circularSpeed(p(a, 'centralMass'), p(a, 'initialDistance')) / 1000;
      const vcB = circularSpeed(p(b, 'centralMass'), p(b, 'initialDistance')) / 1000;
      bullets.push(`Local circular speed at launch: ${fmt(vcA, 3)} km/s for A and ${fmt(vcB, 3)} km/s for B. A launches at ${fmt(p(a, 'initialVelocity'), 3)} km/s, B at ${fmt(p(b, 'initialVelocity'), 3)} km/s. The ratio v_launch/v_circular determines whether the launch point is periapsis, apoapsis or part of a circle.`);
      bullets.push(`Specific orbital energy: ${text(resA, 'Specific energy')} (A) vs ${text(resB, 'Specific energy')} (B). Negative means bound; zero is parabolic escape; positive is hyperbolic escape.`);
      bullets.push(`Eccentricity: ${fmt(eA ?? 0, 3)} vs ${fmt(eB ?? 0, 3)}. A circular orbit has e ≈ 0; an ellipse has 0 < e < 1; an unbound trajectory has e ≥ 1.`);
      const perA = measurement(resA, 'Orbital period');
      const perB = measurement(resB, 'Orbital period');
      if (perA && perB) bullets.push(`Orbital period: A = ${text(resA, 'Orbital period')}, B = ${text(resB, 'Orbital period')}. Period follows T = 2π√(a³/μ) and is only defined for bound orbits.`);
      return { headline, bullets };
    }

    case 'matrix_transformations': {
      const detA = numeric(resA, 'Determinant');
      const detB = numeric(resB, 'Determinant');
      const bullets: string[] = [];
      const headline = `Determinant: det(A) = ${fmt(detA ?? 0, 3)}, det(B) = ${fmt(detB ?? 0, 3)}.`;
      bullets.push(`Area scale is |det|: A scales areas by ${fmt(Math.abs(detA ?? 0), 3)}× and B by ${fmt(Math.abs(detB ?? 0), 3)}×. ${detA !== null && detB !== null ? `The ratio of area factors (B/A) is ${Math.abs(detA) > 1e-12 ? fmt(Math.abs(detB / detA), 3) : 'undefined (A is singular)'}.` : ''}`);
      bullets.push(`Rank: A = ${text(resA, 'Rank')}, B = ${text(resB, 'Rank')}. A rank-2 matrix is invertible; rank 1 collapses the plane onto a line; rank 0 maps everything to the origin.`);
      bullets.push(`Eigenvalues: A has ${text(resA, 'Eigenvalues')}; B has ${text(resB, 'Eigenvalues')}. Complex conjugate eigenvalues signal a rotation component; real eigenvalues give eigen-directions that the canvas draws as dashed lines. A has ${text(resA, 'Real eigenvectors')} real eigenvector(s), B has ${text(resB, 'Real eigenvectors')}.`);
      bullets.push(`Engine summaries — A: ${resA.summary} B: ${resB.summary}`);
      return { headline, bullets: bullets.slice(0, 4) };
    }

    case 'function_explorer': {
      const bullets: string[] = [];
      const headline = `Slope at x₀: A = ${text(resA, 'Slope f′(x₀)')}, B = ${text(resB, 'Slope f′(x₀)')}.`;
      bullets.push(`Function value: A = ${text(resA, 'f(x₀)')}, B = ${text(resB, 'f(x₀)')}; definite integral from the left edge of each domain to x₀: A = ${text(resA, 'Definite integral')}, B = ${text(resB, 'Definite integral')}.`);
      bullets.push(`Roots in view: A = ${text(resA, 'Roots in view')}, B = ${text(resB, 'Roots in view')}; critical points: A = ${text(resA, 'Critical points')}, B = ${text(resB, 'Critical points')}.`);
      bullets.push(`Engine summaries — A: ${resA.summary} B: ${resB.summary}`);
      const famA = text(resA, 'Family');
      const famB = text(resB, 'Family');
      if (famA !== famB) bullets.unshift(`Different function families: A is ${famA}, B is ${famB}. Slopes, roots and areas describe different shapes, so compare the shapes and the formulas rather than treating the numbers as the same quantity.`);
      return { headline, bullets: bullets.slice(0, 4) };
    }

    case 'gradient_descent': {
      const lrA = p(a, 'learningRate');
      const lrB = p(b, 'learningRate');
      const stepsA = numeric(resA, 'Iterations run');
      const stepsB = numeric(resB, 'Iterations run');
      const lossA = numeric(resA, 'Final loss f(x)');
      const lossB = numeric(resB, 'Final loss f(x)');
      const sameLoss = a.lossFunction === b.lossFunction;
      const bullets: string[] = [];
      const headline = `Outcome: A = ${text(resA, 'Outcome')} after ${text(resA, 'Iterations run')} iteration(s); B = ${text(resB, 'Outcome')} after ${text(resB, 'Iterations run')} iteration(s).`;
      if (sameLoss) {
        bullets.push(`Both runs use the ${a.lossFunction === 'double_well' ? 'double-well loss' : 'quadratic bowl'} from x₀ = ${fmt(p(a, 'initialX'), 2)} (A) and x₀ = ${fmt(p(b, 'initialX'), 2)} (B). Learning rates are η = ${fmt(lrA, 2)} (A) and η = ${fmt(lrB, 2)} (B).`);
      } else {
        bullets.push('The two sides use different loss functions, so identical learning rates have different stability limits: the quadratic bowl is stable for η < 2.00, while the double well is locally stable only for η < 1.00 near its minima.');
      }
      if (a.lossFunction === 'quadratic' && b.lossFunction === 'quadratic') {
        const cA = Math.abs(1 - lrA);
        const cB = Math.abs(1 - lrB);
        bullets.push(`Per-step error factor on the quadratic bowl: |1 − η| = ${fmt(cA, 3)} for A and ${fmt(cB, 3)} for B. Smaller than 1 shrinks the distance to the minimum; 1 or more means the error does not shrink. After k steps the error scales like |1 − η|ᵏ.`);
      }
      bullets.push(`Final loss: ${text(resA, 'Final loss f(x)')} (A) vs ${text(resB, 'Final loss f(x)')} (B). Final gradient: ${text(resA, 'Final gradient f′(x)')} vs ${text(resB, 'Final gradient f′(x)')}. ${stepsA !== null && stepsB !== null && stepsA !== stepsB ? `A ran ${fmt(stepsA, 0)} steps while B ran ${fmt(stepsB, 0)} within the same maximum of ${fmt(p(a, 'maxIterations'), 0)} iterations.` : ''}`);
      if (sameLoss && lossA !== null && lossB !== null && lossA !== lossB) {
        bullets.push(`The lower displayed final loss belongs to configuration ${lossA < lossB ? 'A' : 'B'}. Compare the loss curves and the number of iterations before judging the effect of learning rate.`);
      }
      return { headline, bullets: bullets.slice(0, 4) };
    }

    case 'kmeans_clustering': {
      const wA = numeric(resA, 'Final WCSS');
      const wB = numeric(resB, 'Final WCSS');
      const bullets: string[] = [];
      const headline = `Final WCSS: A = ${text(resA, 'Final WCSS')} (k = ${text(resA, 'Clusters k')}), B = ${text(resB, 'Final WCSS')} (k = ${text(resB, 'Clusters k')}).`;
      bullets.push(`Both runs start from the same dataset only if the dataset size, distribution and seed match: A uses ${text(resA, 'Dataset size')} with parameters ${JSON.stringify({ points: p(a, 'points'), distribution: a.distribution, seed: p(a, 'seed') })}; B uses ${text(resB, 'Dataset size')} with ${JSON.stringify({ points: p(b, 'points'), distribution: b.distribution, seed: p(b, 'seed') })}.`);
      if (wA !== null && wB !== null) {
        const lower = wA <= wB ? 'A' : 'B';
        bullets.push(`The lower WCSS is ${fmt(Math.min(wA, wB), 2)} for configuration ${lower}. WCSS measures tightness, not correctness: adding clusters almost always lowers it, so a lower value does not automatically mean a more meaningful clustering.`);
      }
      bullets.push(`Centroid updates: A = ${text(resA, 'Centroid updates')}, B = ${text(resB, 'Centroid updates')}. Convergence: A = ${text(resA, 'Converged')}, B = ${text(resB, 'Converged')}. A run that stops at the iteration limit has not yet reached a fixed partition.`);
      bullets.push(`The three-blob dataset is the fairest controlled comparison: use the same points, distribution and seed, then change only k or the initialisation. On rings or elongated clouds, k-means’s straight-line boundaries may not match the visual groups at any k.`);
      return { headline, bullets: bullets.slice(0, 4) };
    }

    default: {
      const count = Math.min(resA.measurements.length, resB.measurements.length, 3);
      const bullets: string[] = [];
      for (let i = 0; i < count; i += 1) {
        bullets.push(`${resA.measurements[i].label}: A = ${text(resA, resA.measurements[i].label)}, B = ${text(resB, resB.measurements[i].label)}.`);
      }
      return { headline: `${meta.title}: compare the measurements below.`, bullets };
    }
  }
}
