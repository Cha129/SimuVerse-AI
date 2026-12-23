export const G = 6.6743e-11;
export const M_EARTH = 5.9722e24;
export const R_EARTH = 6.371e6;
/** UI distance unit: 10^7 m. */
export const DISTANCE_UNIT = 1e7;

export interface OrbitalParams {
  /** Central mass in Earth masses. */
  centralMass: number;
  /** Initial orbital distance in units of 10^7 m. */
  initialDistance: number;
  /** Initial tangential speed in km/s. */
  initialVelocity: number;
}

export interface OrbitalElements {
  mu: number;
  r0: number;
  v0: number;
  specificEnergy: number;
  angularMomentum: number;
  semiMajorAxis: number | null;
  eccentricity: number;
  periapsis: number | null;
  apoapsis: number | null;
  period: number | null;
  bound: boolean;
  classification: 'circular' | 'elliptical' | 'parabolic' | 'hyperbolic';
  label: string;
}

export interface OrbitSample {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  speed: number;
  specificEnergy: number;
}

export interface OrbitalData {
  params: OrbitalParams;
  elements: OrbitalElements;
  samples: OrbitSample[];
  graphSamples: OrbitSample[];
  duration: number;
  bodyRadiusM: number;
  maxRadius: number;
  energyDriftPct: number;
  truncated: boolean;
}

export interface OrbitalResult extends OrbitalData {
  measurements: import('../types').Measurement[];
  graphs: import('../types').GraphSpec[];
  summary: string;
  valid: boolean;
}

export function circularSpeed(centralMassEarth: number, distanceUnits: number): number {
  const mu = G * M_EARTH * centralMassEarth;
  const r = distanceUnits * DISTANCE_UNIT;
  return Math.sqrt(mu / r);
}

export function escapeSpeed(centralMassEarth: number, distanceUnits: number): number {
  return Math.sqrt(2) * circularSpeed(centralMassEarth, distanceUnits);
}

export function orbitalElements(centralMassEarth: number, r0: number, v0: number): OrbitalElements {
  if (![centralMassEarth, r0, v0].every(Number.isFinite)) {
    throw new RangeError('Orbital parameters must be finite.');
  }
  if (centralMassEarth <= 0) throw new RangeError('Central mass must be positive.');
  if (r0 <= 0) throw new RangeError('Orbital distance must be positive.');
  if (v0 < 0) throw new RangeError('Launch speed cannot be negative.');
  const mu = G * M_EARTH * centralMassEarth;
  const specificEnergy = (v0 * v0) / 2 - mu / r0;
  const angularMomentum = r0 * v0;
  const bound = specificEnergy < -1e-12 * (mu / r0);
  let semiMajorAxis: number | null = null;
  let period: number | null = null;
  let periapsis: number | null = null;
  let apoapsis: number | null = null;
  let eccentricity: number;
  if (bound) {
    semiMajorAxis = -mu / (2 * specificEnergy);
    eccentricity = Math.sqrt(Math.max(0, 1 + (2 * specificEnergy * angularMomentum * angularMomentum) / (mu * mu)));
    period = 2 * Math.PI * Math.sqrt((semiMajorAxis ** 3) / mu);
    periapsis = semiMajorAxis * (1 - eccentricity);
    apoapsis = semiMajorAxis * (1 + eccentricity);
  } else {
    eccentricity = Math.sqrt(Math.max(0, 1 + (2 * specificEnergy * angularMomentum * angularMomentum) / (mu * mu)));
    eccentricity = Math.max(1, eccentricity);
  }
  const circular = Math.abs(v0 - Math.sqrt(mu / r0)) / Math.sqrt(mu / r0) < 0.004;
  let classification: OrbitalElements['classification'];
  let label: string;
  if (!bound) {
    classification = Math.abs(specificEnergy) < 1e-9 * (mu / r0) ? 'parabolic' : 'hyperbolic';
    label = classification === 'parabolic' ? 'Parabolic escape' : 'Hyperbolic escape';
  } else if (circular || eccentricity < 0.004) {
    classification = 'circular';
    label = 'Circular orbit';
  } else {
    classification = 'elliptical';
    label = 'Elliptical orbit';
  }
  return {
    mu,
    r0,
    v0,
    specificEnergy,
    angularMomentum,
    semiMajorAxis,
    eccentricity,
    periapsis,
    apoapsis,
    period,
    bound,
    classification,
    label,
  };
}

function measurement(
  label: string,
  value: string,
  unit?: string,
  hint?: string,
  tone?: import('../types').Measurement['tone'],
): import('../types').Measurement {
  return { label, value, unit, hint, tone };
}

function formatPeriod(period: number): { value: string; unit: string } {
  if (period >= 86400) return { value: (period / 86400).toFixed(2), unit: 'days' };
  if (period >= 3600) return { value: (period / 3600).toFixed(2), unit: 'h' };
  return { value: period.toFixed(1), unit: 's' };
}

/**
 * Integrates the two-body problem with the symplectic velocity-Verlet scheme.
 * Initial state: position (0, r0), tangential velocity (v0, 0). Units are SI.
 */
export function simulateOrbit(params: OrbitalParams): OrbitalResult {
  const { centralMass, initialDistance, initialVelocity } = params;
  if (![centralMass, initialDistance, initialVelocity].every(Number.isFinite)) {
    throw new RangeError('Orbital parameters must be finite.');
  }
  if (centralMass < 0.01 || centralMass > 100) throw new RangeError('Central mass is outside the supported range.');
  if (initialDistance <= 0.05 || initialDistance > 100) throw new RangeError('Initial distance is outside the supported range.');
  if (initialVelocity <= 0 || initialVelocity > 100) throw new RangeError('Initial velocity must be positive and finite.');

  const r0 = initialDistance * DISTANCE_UNIT;
  const v0 = initialVelocity * 1000;
  const elements = orbitalElements(centralMass, r0, v0);
  const mu = elements.mu;

  const circularPeriod = 2 * Math.PI * Math.sqrt((r0 ** 3) / mu);
  const targetSpan = 3 * circularPeriod;
  const steps = 3600;
  const dt = targetSpan / steps;
  const stopRadius = 10 * r0;

  let x = 0;
  let y = r0;
  let vx = v0;
  let vy = 0;
  let t = 0;

  const makeSample = (): OrbitSample => {
    const r = Math.hypot(x, y);
    const speed = Math.hypot(vx, vy);
    return {
      t,
      x,
      y,
      vx,
      vy,
      r,
      speed,
      specificEnergy: (speed * speed) / 2 - mu / r,
    };
  };

  const samples: OrbitSample[] = [makeSample()];
  let truncated = false;

  const accel = (px: number, py: number): [number, number] => {
    const r3 = (px * px + py * py) ** 1.5;
    return [(-mu * px) / r3, (-mu * py) / r3];
  };

  let [ax, ay] = accel(x, y);
  for (let i = 0; i < steps; i += 1) {
    x += vx * dt + 0.5 * ax * dt * dt;
    y += vy * dt + 0.5 * ay * dt * dt;
    const r = Math.hypot(x, y);
    if (!Number.isFinite(r) || r <= 0) throw new Error('Orbital integration encountered an invalid state.');
    const [nax, nay] = accel(x, y);
    vx += 0.5 * (ax + nax) * dt;
    vy += 0.5 * (ay + nay) * dt;
    ax = nax;
    ay = nay;
    t += dt;
    const sample = makeSample();
    samples.push(sample);
    if (r > stopRadius || r < 0.03 * r0) {
      truncated = r > stopRadius;
      break;
    }
  }

  const first = samples[0];
  const last = samples[samples.length - 1];
  const energyScale = Math.max(Math.abs(first.specificEnergy), mu / r0);
  const energyDriftPct = (Math.abs(last.specificEnergy - first.specificEnergy) / energyScale) * 100;
  const maxRadius = samples.reduce((max, s) => Math.max(max, s.r), 0);

  const stride = Math.max(1, Math.floor(samples.length / 320));
  const graphSamples = samples.filter((_, index) => index % stride === 0);
  if (graphSamples[graphSamples.length - 1] !== last) graphSamples.push(last);

  const duration = last.t;
  const data: OrbitalData = {
    params: { ...params },
    elements,
    samples,
    graphSamples,
    duration,
    bodyRadiusM: R_EARTH,
    maxRadius,
    energyDriftPct,
    truncated,
  };

  const measurements: import('../types').Measurement[] = [
    measurement('Orbit class', elements.label, '', undefined, elements.bound ? 'accent' : 'warning'),
  ];
  if (elements.bound && elements.period !== null && elements.semiMajorAxis !== null) {
    const p = formatPeriod(elements.period);
    measurements.push(
      measurement('Orbital period', p.value, p.unit, 'Kepler’s third law, T = 2π√(a³/μ)', 'violet'),
      measurement('Semi-major axis', (elements.semiMajorAxis / DISTANCE_UNIT).toFixed(3), '×10⁷ m', 'From the vis-viva relation 1/a = 2/r₀ − v₀²/μ', 'neutral'),
    );
  } else {
    measurements.push(
      measurement('Orbital period', 'Unbound', '', 'No closed orbit exists when specific energy ε ≥ 0', 'warning'),
      measurement('Semi-major axis', '—', '', 'Hyperbolic or parabolic trajectory', 'neutral'),
    );
  }
  measurements.push(
    measurement('Eccentricity', elements.eccentricity.toFixed(3), '', '0 = circle, 0 < e < 1 = ellipse, e ≥ 1 = escape', 'accent'),
    measurement('Specific energy', (elements.specificEnergy / 1e6).toFixed(3), 'MJ/kg', 'ε = v₀²/2 − μ/r₀; negative means bound', elements.bound ? 'success' : 'warning'),
    measurement('Angular momentum', (elements.angularMomentum / 1e10).toFixed(3), '×10¹⁰ m²/s', 'h = r₀ v₀ for a tangential launch', 'neutral'),
    measurement(
      'Integration energy drift',
      energyDriftPct < 0.001 ? '<0.001' : energyDriftPct.toFixed(3),
      '%',
      'Relative change in specific energy over the run (velocity Verlet)',
      energyDriftPct < 0.1 ? 'success' : 'warning',
    ),
  );

  const graphs: import('../types').GraphSpec[] = [
    {
      id: 'orbit-radius',
      title: 'Orbital radius vs time',
      description: 'Distance from the central body. A circle stays flat; an ellipse rises and falls between periapsis and apoapsis.',
      xLabel: 'Time (h)',
      yLabel: 'Radius (×10⁷ m)',
      xUnit: 'h',
      yUnit: '×10⁷ m',
      series: [
        {
          name: 'r(t)',
          color: '#22D3EE',
          data: graphSamples.map((s) => ({ x: s.t / 3600, y: s.r / DISTANCE_UNIT })),
        },
      ],
    },
    {
      id: 'orbit-energy',
      title: 'Specific energy conservation',
      description: 'The symplectic integrator keeps specific orbital energy nearly constant. Any drift here is numerical, not physical.',
      xLabel: 'Time (h)',
      yLabel: 'Specific energy (MJ/kg)',
      xUnit: 'h',
      yUnit: 'MJ/kg',
      series: [
        {
          name: 'ε(t)',
          color: '#34D399',
          data: graphSamples.map((s) => ({ x: s.t / 3600, y: s.specificEnergy / 1e6 })),
        },
      ],
    },
  ];

  let summary: string;
  if (elements.classification === 'circular') {
    summary = `The launch speed ${initialVelocity.toFixed(3)} km/s is essentially the circular speed at ${initialDistance.toFixed(2)}×10⁷ m from a ${centralMass.toFixed(2)} M⊕ body. The orbit is circular with period ${elements.period ? formatPeriod(elements.period).value + ' ' + formatPeriod(elements.period).unit : '—'} and specific energy ${(elements.specificEnergy / 1e6).toFixed(3)} MJ/kg.`;
  } else if (elements.classification === 'elliptical') {
    summary = `At ${initialDistance.toFixed(2)}×10⁷ m the speed ${initialVelocity.toFixed(3)} km/s differs from the local circular speed, so the trajectory is an ellipse (e = ${elements.eccentricity.toFixed(3)}) with period ${elements.period ? formatPeriod(elements.period).value + ' ' + formatPeriod(elements.period).unit : '—'}. The launch point is the ${elements.v0 > Math.sqrt(elements.mu / elements.r0) ? 'periapsis' : 'apoapsis'}.`;
  } else {
    summary = `The launch speed ${initialVelocity.toFixed(3)} km/s is at least the local escape speed, so the orbit is unbound (${elements.label.toLowerCase()}, e = ${elements.eccentricity.toFixed(3)}). Specific orbital energy is positive: ${(elements.specificEnergy / 1e6).toFixed(3)} MJ/kg.`;
  }
  summary += truncated
    ? ' The plotted path stops at ten times the launch radius so the initial orbit remains readable.'
    : ` Over the run the relative energy drift is ${energyDriftPct < 0.001 ? 'below 0.001' : energyDriftPct.toFixed(3)}%.`;

  return {
    measurements,
    graphs,
    summary,
    valid: true,
    ...data,
  };
}
