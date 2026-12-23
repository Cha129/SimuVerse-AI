export interface PendulumParams {
  length: number;
  gravity: number;
  initialAngle: number;
  mass: number;
  damping: number;
}

export interface PendulumSample {
  t: number;
  theta: number;
  thetaDeg: number;
  omega: number;
  ke: number;
  pe: number;
  total: number;
}

export interface PendulumResult {
  params: PendulumParams;
  samples: PendulumSample[];
  graphSamples: PendulumSample[];
  duration: number;
  periodSmall: number;
  periodExact: number;
  periodMeasured: number;
  frequency: number;
  omega0: number;
  initialEnergy: number;
  maxSpeed: number;
  nonlinearCorrectionPct: number;
  energyRetainedPct: number;
  dampingRatio: number;
  regime: string;
  method: string;
}

const DEG = Math.PI / 180;

function assertValid(p: PendulumParams): void {
  const values = [p.length, p.gravity, p.initialAngle, p.mass, p.damping];
  if (values.some((v) => !Number.isFinite(v))) {
    throw new RangeError('Pendulum parameters must all be finite numbers.');
  }
  if (p.length <= 0) throw new RangeError('Pendulum length must be positive.');
  if (p.gravity <= 0) throw new RangeError('Gravitational acceleration must be positive.');
  if (p.initialAngle <= 0 || p.initialAngle >= 180) {
    throw new RangeError('Initial angle must lie strictly between 0 and 180 degrees.');
  }
  if (p.mass <= 0) throw new RangeError('Mass must be positive.');
  if (p.damping < 0) throw new RangeError('Damping cannot be negative.');
}

/** Small-angle period T = 2π√(L/g). */
export function smallAnglePeriod(length: number, gravity: number): number {
  return 2 * Math.PI * Math.sqrt(length / gravity);
}

/**
 * Amplitude-correct period of the undamped nonlinear pendulum:
 * T = 4√(L/g) K(k), k = sin(θ₀/2), with K evaluated by the AGM algorithm.
 */
export function ellipticPeriod(length: number, gravity: number, theta0Rad: number): number {
  const k = Math.sin(theta0Rad / 2);
  let a = 1;
  let b = Math.sqrt(1 - k * k);
  for (let i = 0; i < 60; i += 1) {
    const nextA = (a + b) / 2;
    const nextB = Math.sqrt(a * b);
    if (Math.abs(nextA - nextB) < 1e-15) {
      a = nextA;
      break;
    }
    a = nextA;
    b = nextB;
  }
  const K = Math.PI / (2 * a);
  return 4 * Math.sqrt(length / gravity) * K;
}

/** Kinetic, potential and total mechanical energy for a pendulum of point mass m. */
export function pendulumEnergy(
  params: Pick<PendulumParams, 'length' | 'gravity' | 'mass'>,
  theta: number,
  omega: number,
): { ke: number; pe: number; total: number } {
  const ke = 0.5 * params.mass * params.length * params.length * omega * omega;
  const pe = params.mass * params.gravity * params.length * (1 - Math.cos(theta));
  return { ke, pe, total: ke + pe };
}

function derivatives(theta: number, omega: number, gOverL: number, damping: number): [number, number] {
  // θ'' = -(g/L) sin θ - b θ'
  return [omega, -gOverL * Math.sin(theta) - damping * omega];
}

/**
 * Integrates the (possibly damped) nonlinear pendulum with classical fourth-order
 * Runge-Kutta. Returns the full trajectory plus a downsampled series for plotting.
 */
export function simulatePendulum(
  params: PendulumParams,
  options: { cycles?: number; dt?: number } = {},
): PendulumResult {
  assertValid(params);
  const { length, gravity, initialAngle, mass, damping } = params;
  const theta0 = initialAngle * DEG;
  const omega0 = Math.sqrt(gravity / length);
  const gOverL = gravity / length;
  const periodSmall = smallAnglePeriod(length, gravity);
  const periodExact = ellipticPeriod(length, gravity, theta0);
  const cycles = options.cycles ?? 4;
  const dt = options.dt ?? 1 / 240;
  const duration = periodExact * cycles;
  const steps = Math.max(1, Math.round(duration / dt));
  const h = duration / steps;
  const initialEnergy = mass * gravity * length * (1 - Math.cos(theta0));

  let theta = theta0;
  let omega = 0;
  const samples: PendulumSample[] = [];

  const pushSample = (t: number) => {
    const energy = pendulumEnergy({ length, gravity, mass }, theta, omega);
    samples.push({
      t,
      theta,
      thetaDeg: theta / DEG,
      omega,
      ke: energy.ke,
      pe: energy.pe,
      total: energy.total,
    });
  };

  pushSample(0);
  for (let i = 0; i < steps; i += 1) {
    const [k1t, k1w] = derivatives(theta, omega, gOverL, damping);
    const [k2t, k2w] = derivatives(theta + (h / 2) * k1t, omega + (h / 2) * k1w, gOverL, damping);
    const [k3t, k3w] = derivatives(theta + (h / 2) * k2t, omega + (h / 2) * k2w, gOverL, damping);
    const [k4t, k4w] = derivatives(theta + h * k3t, omega + h * k3w, gOverL, damping);
    theta += (h / 6) * (k1t + 2 * k2t + 2 * k3t + k4t);
    omega += (h / 6) * (k1w + 2 * k2w + 2 * k3w + k4w);
    if (!Number.isFinite(theta) || !Number.isFinite(omega)) {
      throw new Error('Pendulum integration became non-finite.');
    }
    pushSample((i + 1) * h);
  }

  // Measure the period from upward zero crossings of angular displacement.
  const crossings: number[] = [];
  for (let i = 1; i < samples.length; i += 1) {
    const a = samples[i - 1];
    const b = samples[i];
    if (a.theta < 0 && b.theta >= 0) {
      const frac = (0 - a.theta) / (b.theta - a.theta);
      crossings.push(a.t + frac * (b.t - a.t));
    }
  }
  let numericallyMeasured: number | null = null;
  if (crossings.length >= 2) {
    let total = 0;
    for (let i = 1; i < crossings.length; i += 1) total += crossings[i] - crossings[i - 1];
    numericallyMeasured = total / (crossings.length - 1);
  }
  const periodMeasured = damping === 0 ? periodExact : (numericallyMeasured ?? periodExact);
  const frequency = 1 / periodMeasured;
  const last = samples[samples.length - 1];
  const energyRetainedPct = initialEnergy > 0 ? (last.total / initialEnergy) * 100 : 100;
  const maxSpeed = Math.sqrt(2 * gravity * length * (1 - Math.cos(theta0)));
  const dampingRatio = damping / (2 * omega0);
  let regime = 'undamped';
  if (damping > 0) {
    if (dampingRatio < 1) regime = 'underdamped';
    else if (dampingRatio === 1) regime = 'critically damped';
    else regime = 'overdamped';
  }

  // Keep ~260 evenly spaced points for charts, always including the endpoints.
  const targetPoints = 260;
  const stride = Math.max(1, Math.floor(samples.length / targetPoints));
  const graphSamples: PendulumSample[] = [];
  for (let i = 0; i < samples.length; i += stride) graphSamples.push(samples[i]);
  if (graphSamples[graphSamples.length - 1] !== last) graphSamples.push(last);

  return {
    params,
    samples,
    graphSamples,
    duration,
    periodSmall,
    periodExact,
    periodMeasured,
    frequency,
    omega0,
    initialEnergy,
    maxSpeed,
    nonlinearCorrectionPct: ((periodExact - periodSmall) / periodSmall) * 100,
    energyRetainedPct,
    dampingRatio,
    regime,
    method: 'Classical fourth-order Runge-Kutta (RK4) on θ″ = -(g/L)·sin θ − b·θ′',
  };
}
