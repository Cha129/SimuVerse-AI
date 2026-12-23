import type { SimulationMeta } from '../types';
import { circularSpeed, escapeSpeed, simulateOrbit } from './engine';

const massUnit = 'M⊕';

export const orbitalMeta: SimulationMeta = {
  id: 'orbital_mechanics',
  title: 'Orbital Mechanics',
  shortTitle: 'Orbits',
  tagline: 'Launch a satellite and see gravity write its path.',
  description:
    'Launch a test mass tangentially around a planet. Adjust mass, radius and speed to produce circular orbits, ellipses or escape trajectories, with live velocity and force vectors.',
  category: 'physics',
  difficulty: 'intermediate',
  tags: ['Gravity', 'Kepler', 'Energy', 'Numerical integration'],
  icon: 'Orbit',
  playbackMode: 'time',
  previewAt: 0.62,
  parameters: [
    {
      key: 'centralMass',
      label: 'Central body mass',
      description: 'Mass of the planet in Earth masses. It sets μ = G·M and therefore both orbital speed and period.',
      kind: 'slider',
      unit: massUnit,
      min: 0.05,
      max: 5,
      step: 0.01,
      default: 1,
      precision: 2,
      derived: (p) => `μ = ${((6.6743e-11 * 5.9722e24 * Number(p.centralMass)) / 1e14).toFixed(3)} × 10¹⁴ m³/s²`,
    },
    {
      key: 'initialDistance',
      label: 'Initial orbital distance',
      description: 'Distance from the planet’s centre, measured in units of 10⁷ m (10,000 km). Earth’s radius is 0.637 × 10⁷ m.',
      kind: 'slider',
      unit: '×10⁷ m',
      min: 0.8,
      max: 6,
      step: 0.05,
      default: 2,
      precision: 2,
      derived: (p) =>
        `v_circular = ${(circularSpeed(Number(p.centralMass), Number(p.initialDistance)) / 1000).toFixed(3)} km/s · v_escape = ${(escapeSpeed(Number(p.centralMass), Number(p.initialDistance)) / 1000).toFixed(3)} km/s`,
    },
    {
      key: 'initialVelocity',
      label: 'Initial tangential velocity',
      description: 'Launch speed perpendicular to the radius. Below circular speed → ellipse; exactly circular → circle; at or above escape speed → unbound.',
      kind: 'slider',
      unit: 'km/s',
      min: 1,
      max: 12,
      step: 0.01,
      default: 4.465,
      precision: 3,
      derived: (p) =>
        `v_escape at r₀ = ${(escapeSpeed(Number(p.centralMass), Number(p.initialDistance)) / 1000).toFixed(3)} km/s`,
    },
  ],
  presets: [
    { id: 'circular', label: 'Circular · 20,000 km', description: 'A circular orbit at 2.0 × 10⁷ m from Earth’s centre.', values: { centralMass: 1, initialDistance: 2, initialVelocity: 4.465 } },
    { id: 'elliptical', label: 'Elliptical', description: 'Slower than circular speed, so the launch point becomes apoapsis.', values: { centralMass: 1, initialDistance: 2, initialVelocity: 3.3 } },
    { id: 'high', label: 'High circular', description: 'A higher orbit moves more slowly: v ∝ 1/√r.', values: { centralMass: 1, initialDistance: 4, initialVelocity: 3.157 } },
    { id: 'mars', label: 'Mars-like', description: 'About 0.107 Earth masses, 10,000 km from the centre.', values: { centralMass: 0.107, initialDistance: 1, initialVelocity: 2.065 } },
    { id: 'escape', label: 'Escape trajectory', description: 'Above local escape speed, the trajectory is unbound.', values: { centralMass: 1, initialDistance: 2, initialVelocity: 7 } },
  ],
  defaultParams: { centralMass: 1, initialDistance: 2, initialVelocity: 4.465 },
  compare: {
    enabled: true,
    aLabel: 'Configuration A',
    bLabel: 'Configuration B',
    defaultB: { initialVelocity: 3.3 },
    note: 'The default pair compares a circular orbit with an elliptical one at the same launch radius.',
  },
  learning: {
    overview:
      'A satellite in orbit is in free fall: gravity continuously bends its straight-line motion into a curve. For a tangential launch from distance r₀, the launch speed decides everything. At the circular speed v_c = √(μ/r₀) the path is a circle. Below it, the launch point is the farthest point of an ellipse. Between circular and escape speed the path is still a closed ellipse; at the escape speed √(2μ/r₀) the orbit opens into a parabola, and above it into a hyperbola. The simulation integrates the two-body equations with velocity Verlet and checks energy conservation numerically.',
    objectives: [
      'Use the vis-viva relation to predict whether a tangential launch gives a circle, ellipse or escape trajectory.',
      'Calculate circular and escape speeds from the central body mass and launch radius.',
      'Relate orbital period, semi-major axis and specific orbital energy through Kepler’s third law.',
      'Inspect the velocity and gravitational-force vectors to explain why the satellite keeps falling toward the planet without hitting it.',
    ],
    assumptions: [
      'Two-body problem only: the satellite is a test mass and the central body is a fixed point mass — no back-reaction from the satellite.',
      'The launch is exactly tangential and prograde; radial velocity starts at zero.',
      'No atmospheric drag, thrust, oblateness, third-body perturbations or relativistic effects are included.',
      'The central body is drawn schematically: the simulation is point-mass dynamics and does not model a surface collision.',
      'The trajectory is integrated in SI units with the symplectic velocity-Verlet scheme; the plotted line may stop at ten times the launch radius so the initial orbit stays readable.',
    ],
    formulas: [
      {
        label: 'Newton’s law of gravitation',
        latex: '\\vec{F} = -\\dfrac{G M m}{r^2}\\,\\hat{r}, \\qquad \\vec{a} = -\\dfrac{\\mu}{r^3}\\,\\vec{r}',
        note: 'μ = GM; the satellite’s mass cancels from its acceleration.',
      },
      {
        label: 'Circular and escape speed',
        latex: 'v_{\\text{circ}} = \\sqrt{\\dfrac{\\mu}{r_0}}, \\qquad v_{\\text{esc}} = \\sqrt{\\dfrac{2\\mu}{r_0}}',
        note: 'Escape speed is √2 times the circular speed at the same radius.',
      },
      {
        label: 'Vis-viva relation',
        latex: 'v^2 = \\mu\\left(\\dfrac{2}{r} - \\dfrac{1}{a}\\right)',
        note: 'The semi-major axis a is positive for bound orbits and negative or infinite for unbound ones.',
      },
      {
        label: 'Specific orbital energy',
        latex: '\\varepsilon = \\dfrac{v^2}{2} - \\dfrac{\\mu}{r} = -\\dfrac{\\mu}{2a}',
        note: 'ε < 0 → bound ellipse or circle; ε = 0 → parabola; ε > 0 → hyperbola.',
      },
      {
        label: 'Eccentricity and period',
        latex: 'e = \\sqrt{1 + \\dfrac{2\\varepsilon h^2}{\\mu^2}}, \\qquad T = 2\\pi\\sqrt{\\dfrac{a^3}{\\mu}}',
        note: 'h = r₀v₀ is specific angular momentum; the period follows Kepler’s third law.',
      },
    ],
    misconceptions: [
      { myth: 'Astronauts float because there is no gravity in orbit.', truth: 'At the International Space Station’s altitude gravity is still about 90% of its surface value. Astronauts float because they and their spacecraft are continuously falling together — free fall.' },
      { myth: 'A satellite stays up because it keeps firing its engines.', truth: 'Once above the atmosphere, a satellite follows a geodesic-like ballistic path with no thrust needed. Its tangential speed makes it miss the planet as it falls.' },
      { myth: 'A higher circular orbit needs a faster speed.', truth: 'Circular speed decreases with radius, v_c = √(μ/r). Raising a satellite requires extra energy, but once there it moves more slowly and has a longer period.' },
      { myth: 'Any speed above circular speed escapes immediately.', truth: 'Between √(μ/r₀) and √(2μ/r₀) the orbit is still a closed ellipse. The launch point becomes periapsis and the satellite returns to it each revolution. Only at the escape speed does ε reach zero.' },
      { myth: 'The orbit period depends on the satellite’s mass.', truth: 'The satellite mass cancels in the two-body acceleration. The period depends on the central mass and the semi-major axis.' },
    ],
    realWorld: [
      'GPS, communications and Earth-observation satellites are placed in carefully chosen circular or elliptical orbits; GPS uses medium Earth orbits with a 12-hour period.',
      'Mission planners use Hohmann transfer ellipses to move spacecraft between circular orbits with minimum propellant.',
      'Escape trajectories send probes to the Moon, Mars and the outer solar system; a lunar flyby is a gravity assist that changes heliocentric energy.',
      'Astronomers infer the masses of planets, stars and black holes from the orbits of bodies around them.',
    ],
    challenge:
      'Keep the central mass at 1 M⊕ and the launch distance at 2.0×10⁷ m. Set the speed to 4.465 km/s (circle), then 3.300 km/s (ellipse) and 7.000 km/s (escape). For each case, predict the sign of specific energy before checking the measurements.',
    predictionQuestion:
      'If the launch speed at 2.0×10⁷ m is reduced from the circular speed of 4.465 km/s to 3.300 km/s, does the launch point become the closest or the farthest point of the new orbit?',
  },
  compute: (params) =>
    simulateOrbit({
      centralMass: Number(params.centralMass),
      initialDistance: Number(params.initialDistance),
      initialVelocity: Number(params.initialVelocity),
    }),
};
