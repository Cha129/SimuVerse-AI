import type { GraphSpec, Measurement, ParameterValues, SimulationMeta, SimulationResult } from '../types';
import { simulatePendulum } from './engine';

export function computePendulum(params: ParameterValues): SimulationResult {
  const result = simulatePendulum({
    length: Number(params.length),
    gravity: Number(params.gravity),
    initialAngle: Number(params.initialAngle),
    mass: Number(params.mass),
    damping: Number(params.damping),
  });

  const measurements: Measurement[] = [
    {
      label: 'Measured period',
      value: result.periodMeasured.toFixed(3),
      unit: 's',
      hint: 'From upward zero crossings of θ(t) for this amplitude',
      tone: 'accent',
    },
    {
      label: 'Frequency',
      value: result.frequency.toFixed(3),
      unit: 'Hz',
      hint: 'f = 1 / T',
      tone: 'violet',
    },
    {
      label: 'Small-angle period',
      value: result.periodSmall.toFixed(3),
      unit: 's',
      hint: 'T₀ = 2π√(L/g); valid only for small θ₀',
      tone: 'neutral',
    },
    {
      label: 'Amplitude correction',
      value: `${result.nonlinearCorrectionPct >= 0 ? '+' : ''}${result.nonlinearCorrectionPct.toFixed(2)}`,
      unit: '%',
      hint: 'Exact nonlinear period relative to T₀',
      tone: Math.abs(result.nonlinearCorrectionPct) > 5 ? 'warning' : 'success',
    },
    {
      label: 'Initial energy',
      value: result.initialEnergy.toFixed(3),
      unit: 'J',
      hint: 'E = mgL(1 − cos θ₀), measured from the lowest point',
      tone: 'success',
    },
    {
      label: 'Energy retained',
      value: result.energyRetainedPct.toFixed(1),
      unit: '%',
      hint: `After ${(result.duration / result.periodExact).toFixed(0)} nonlinear periods`,
      tone: result.energyRetainedPct > 95 ? 'success' : 'warning',
    },
  ];

  const graphs: GraphSpec[] = [
    {
      id: 'pendulum-theta',
      title: 'Angular displacement vs time',
      description:
        'Numerically integrated θ(t). For a nonlinear pendulum the oscillation is not a perfect sinusoid, especially above ~20°.',
      xLabel: 'Time t (s)',
      yLabel: 'Angle θ (deg)',
      xUnit: 's',
      yUnit: 'deg',
      series: [
        {
          name: 'θ(t)',
          color: '#22D3EE',
          data: result.graphSamples.map((s) => ({ x: s.t, y: s.thetaDeg })),
        },
      ],
    },
    {
      id: 'pendulum-energy',
      title: 'Energy exchange',
      description: 'Kinetic energy trades with gravitational potential energy. The total falls only when damping is non-zero.',
      xLabel: 'Time t (s)',
      yLabel: 'Energy (J)',
      xUnit: 's',
      yUnit: 'J',
      series: [
        { name: 'Kinetic', color: '#22D3EE', data: result.graphSamples.map((s) => ({ x: s.t, y: s.ke })) },
        { name: 'Potential', color: '#8B5CF6', data: result.graphSamples.map((s) => ({ x: s.t, y: s.pe })) },
        { name: 'Total', color: '#34D399', data: result.graphSamples.map((s) => ({ x: s.t, y: s.total })) },
      ],
    },
  ];

  const environment =
    Math.abs(result.params.gravity - 9.81) < 0.02
      ? 'Earth'
      : Math.abs(result.params.gravity - 1.62) < 0.02
        ? 'the Moon'
        : Math.abs(result.params.gravity - 3.71) < 0.02
          ? 'Mars'
          : `a world with g = ${result.params.gravity.toFixed(2)} m/s²`;
  const dampingNote =
    result.params.damping === 0
      ? 'With no damping, the total mechanical energy is conserved to within numerical error.'
      : `Linear damping b = ${result.params.damping.toFixed(2)} s⁻¹ dissipates energy; ${result.energyRetainedPct.toFixed(1)}% remains after the run.`;

  return {
    measurements,
    graphs,
    summary: `A ${result.params.length.toFixed(2)} m pendulum with a ${result.params.initialAngle.toFixed(0)}° release swings with period ${result.periodMeasured.toFixed(3)} s on ${environment} (frequency ${result.frequency.toFixed(3)} Hz). The small-angle formula gives ${result.periodSmall.toFixed(3)} s; the full nonlinear period is ${Math.abs(result.nonlinearCorrectionPct).toFixed(2)}% ${result.nonlinearCorrectionPct >= 0 ? 'longer' : 'shorter'}. ${dampingNote}`,
    valid: true,
    duration: result.duration,
    data: result,
  };
}

export const pendulumMeta: SimulationMeta = {
  id: 'simple_pendulum',
  title: 'Simple Pendulum',
  shortTitle: 'Pendulum',
  tagline: 'Length, gravity and amplitude shape every swing.',
  description:
    'Integrate the nonlinear pendulum equation, compare Earth, Moon and Mars, and watch kinetic and potential energy trade places in real time.',
  category: 'physics',
  difficulty: 'beginner',
  tags: ['Oscillations', 'Gravity', 'Nonlinear dynamics', 'Energy'],
  icon: 'Timer',
  playbackMode: 'time',
  previewAt: 0.3,
  parameters: [
    {
      key: 'length',
      label: 'Length',
      description: 'Distance from the pivot to the centre of mass of the bob.',
      kind: 'slider',
      unit: 'm',
      min: 0.2,
      max: 5,
      step: 0.05,
      default: 2,
      precision: 2,
    },
    {
      key: 'gravity',
      label: 'Gravitational acceleration',
      description: 'Local surface gravity. Try the Earth, Moon and Mars presets.',
      kind: 'slider',
      unit: 'm/s²',
      min: 0.5,
      max: 25,
      step: 0.01,
      default: 9.81,
      precision: 2,
    },
    {
      key: 'initialAngle',
      label: 'Initial angle',
      description: 'Release angle measured from the downward vertical. Large angles need the nonlinear model.',
      kind: 'slider',
      unit: '°',
      min: 1,
      max: 120,
      step: 1,
      default: 15,
      precision: 0,
    },
    {
      key: 'mass',
      label: 'Bob mass',
      description: 'In the ideal model the mass changes the stored energy, but not the period.',
      kind: 'slider',
      unit: 'kg',
      min: 0.1,
      max: 5,
      step: 0.1,
      default: 1,
      precision: 1,
    },
    {
      key: 'damping',
      label: 'Damping coefficient',
      description: 'Linear viscous damping b in θ″ = −(g/L) sin θ − b θ′. Zero gives an undamped ideal pendulum.',
      kind: 'slider',
      unit: 's⁻¹',
      min: 0,
      max: 0.8,
      step: 0.01,
      default: 0,
      precision: 2,
    },
  ],
  presets: [
    { id: 'earth', label: 'Earth', description: 'Standard gravity, 2 m, 15° release.', values: { length: 2, gravity: 9.81, initialAngle: 15, mass: 1, damping: 0 } },
    { id: 'moon', label: 'Moon', description: 'Lunar gravity, 1.62 m/s².', values: { gravity: 1.62 } },
    { id: 'mars', label: 'Mars', description: 'Martian gravity, 3.71 m/s².', values: { gravity: 3.71 } },
    { id: 'large', label: 'Large amplitude', description: '75° release exposes the nonlinear period shift.', values: { initialAngle: 75, damping: 0 } },
    { id: 'damped', label: 'Damped', description: 'Adds light viscous damping.', values: { damping: 0.2 } },
  ],
  defaultParams: { length: 2, gravity: 9.81, initialAngle: 15, mass: 1, damping: 0 },
  compare: {
    enabled: true,
    aLabel: 'Configuration A',
    bLabel: 'Configuration B',
    defaultB: { gravity: 1.62 },
    note: 'Start with Earth on the left and the Moon on the right, then adjust each side independently.',
  },
  learning: {
    overview:
      'A simple pendulum is a point mass attached to a light, inextensible string that swings under gravity. The restoring force is proportional to sin θ, not θ, so the motion is exactly simple harmonic only in the small-angle limit. For any release angle below 180° the full motion is periodic; its period grows with amplitude and depends on length and gravity, but not on the bob mass.',
    objectives: [
      'Relate the period of a pendulum to its length and local gravitational acceleration.',
      'Distinguish the small-angle approximation T₀ = 2π√(L/g) from the full nonlinear period.',
      'Interpret the exchange between kinetic and gravitational potential energy during a swing.',
      'Explain why damping reduces amplitude and how it affects the measured period.',
    ],
    assumptions: [
      'The string is massless, inextensible and taut; the bob is a point mass.',
      'The pivot is frictionless and air drag is represented by a linear viscous term −bθ′.',
      'Gravity is uniform over the swing and the pendulum stays in a vertical plane.',
      'The small-angle formula T₀ = 2π√(L/g) is only accurate when θ₀ is small (about 1% error near 20°).',
      'The simulation starts from rest at the release angle; no driving torque is applied.',
    ],
    formulas: [
      {
        label: 'Small-angle period',
        latex: 'T_0 = 2\\pi\\sqrt{\\dfrac{L}{g}}',
        note: 'Independent of mass and amplitude; accurate only for θ₀ ≪ 1 rad.',
      },
      {
        label: 'Nonlinear period',
        latex: 'T = 4\\sqrt{\\dfrac{L}{g}}\\,K\\!\\left(\\sin\\dfrac{\\theta_0}{2}\\right)',
        note: 'K is the complete elliptic integral of the first kind, evaluated here with the arithmetic–geometric mean.',
      },
      {
        label: 'Equation of motion',
        latex: '\\ddot{\\theta} = -\\dfrac{g}{L}\\sin\\theta - b\\dot{\\theta}',
        note: 'Integrated with classical fourth-order Runge–Kutta at 240 steps per nominal second.',
      },
      {
        label: 'Mechanical energy',
        latex: 'E = \\tfrac{1}{2}mL^2\\dot{\\theta}^2 + mgL(1-\\cos\\theta)',
        note: 'Potential energy is measured from the lowest point of the swing.',
      },
      {
        label: 'Amplitude correction',
        latex: 'T \\approx T_0\\left(1 + \\tfrac{1}{16}\\theta_0^2 + \\tfrac{11}{3072}\\theta_0^4 + \\cdots\\right)',
        note: 'A useful series for moderate angles; the simulation uses the exact elliptic result and RK4 integration.',
      },
    ],
    misconceptions: [
      { myth: 'A heavier bob swings with a longer period.', truth: 'In the ideal pendulum, mass cancels from the equation of motion: θ″ = −(g/L) sin θ. A heavier bob carries more energy but swings at the same rate.' },
      { myth: 'The small-angle formula works for any release angle.', truth: 'The formula assumes sin θ ≈ θ. At 60° the true period is already about 6.5% longer; at 120° it is far longer and the motion is visibly non-sinusoidal.' },
      { myth: 'The Moon has no gravity, so a pendulum would not swing there.', truth: 'Lunar surface gravity is about 1.62 m/s², roughly one sixth of Earth’s. The same pendulum still swings, but with a period about √6 ≈ 2.45 times longer.' },
      { myth: 'The period depends on amplitude in every pendulum.', truth: 'In the ideal small-angle model it does not. At large amplitudes, period lengthening is a real nonlinear effect, not a measurement error.' },
    ],
    realWorld: [
      'Grandfather clocks and precision pendulum clocks use the near-constant small-angle period to keep time.',
      'Geophysicists measure g with reversible pendulums and gravimeters; relative pendulums were used to survey mineral deposits.',
      'Seismometers and inertial sensors often model their proof mass as a damped pendulum or spring–mass oscillator.',
      'Suspension systems in precision instruments, from gravitational-wave detectors to building dampers, are tuned oscillators with controlled damping.',
    ],
    challenge:
      'Double the length while keeping gravity and amplitude fixed. Predict the new period first, then test it. Finally, set the release angle to 75° and explain why the measured period is longer than T₀.',
    predictionQuestion:
      'A 2 m pendulum is moved from Earth to the Moon with the same release angle. Will it swing faster or slower, and by roughly what factor?',
  },
  compute: computePendulum,
};
