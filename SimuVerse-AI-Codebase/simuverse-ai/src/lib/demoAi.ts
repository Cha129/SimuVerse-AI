import type {
  CopilotReply,
  Difficulty,
  ExperimentConfig,
  ParameterValues,
  SimulationResult,
} from '../simulations/types';
import type { RegisteredSimulation } from '../simulations/registry';
import { getSimulation, simulations } from '../simulations/registry';
import { formatParamValue, sanitizeParams } from './validation';
import { circularSpeed } from '../simulations/orbitalMechanics/engine';
import { validateExpression } from '../simulations/functionExplorer/parser';

export interface DemoGenerateInput {
  prompt: string;
  subject?: string;
  difficulty?: Difficulty;
}

export type CopilotAction =
  | 'explain'
  | 'math'
  | 'predict'
  | 'graph'
  | 'suggest'
  | 'quiz'
  | 'misconceptions'
  | 'real-world'
  | 'ask';

export const COPILOT_ACTIONS: CopilotAction[] = [
  'explain',
  'math',
  'predict',
  'graph',
  'suggest',
  'quiz',
  'misconceptions',
  'real-world',
  'ask',
];

const round = (value: number, digits = 3): number => Number(value.toFixed(digits));

function firstNumber(text: string, pattern: RegExp): number | undefined {
  const match = pattern.exec(text);
  if (!match) return undefined;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : undefined;
}

function suggestionsFor(prompt: string, subject?: string): NonNullable<ExperimentConfig['suggestions']> {
  const ordered: RegisteredSimulation[] = [...simulations];
  const moveFirst = (ids: string[]) => {
    const picked = ids.map((id) => getSimulation(id)).filter((s): s is RegisteredSimulation => Boolean(s));
    const rest = ordered.filter((s) => !ids.includes(s.id));
    return [...picked, ...rest];
  };
  let list = ordered;
  if (/projectile|kinematic|free[\s-]?fall|trajectory|launch angle/i.test(prompt)) {
    list = moveFirst(['orbital_mechanics', 'simple_pendulum', 'matrix_transformations']);
  } else if (/acid|base|ph\b|titrat|molecul|reaction|bond|periodic table/i.test(prompt)) {
    list = moveFirst(['function_explorer', 'wave_interference', 'kmeans_clustering']);
  } else if (/sort|search|graph algorithm|recursion|complexity|data structure|turing/i.test(prompt)) {
    list = moveFirst(['gradient_descent', 'kmeans_clustering', 'matrix_transformations']);
  } else if (subject) {
    const inSubject = ordered.filter((s) => s.category === subject);
    list = [...inSubject, ...ordered.filter((s) => s.category !== subject)];
  }
  return list.slice(0, 3).map((sim) => ({ simulationId: sim.id, title: sim.title, reason: sim.tagline }));
}

function makeConfig(
  simulationId: string,
  params: ParameterValues,
  difficulty: Difficulty | undefined,
  options: {
    title: string;
    description?: string;
    objectives?: string[];
    predictionQuestion?: string;
    caveats?: string[];
    notes?: string[];
  },
): ExperimentConfig {
  const meta = getSimulation(simulationId);
  if (!meta) throw new Error(`Demo matcher referenced unknown simulation "${simulationId}".`);
  const sanitized = sanitizeParams(meta, { ...meta.defaultParams, ...params });
  return {
    status: 'supported',
    simulationId: meta.id,
    title: options.title,
    description: options.description ?? meta.description,
    parameters: sanitized.params,
    difficulty: difficulty ?? meta.difficulty,
    learningObjectives: options.objectives ?? meta.learning.objectives.slice(0, 4),
    predictionQuestion: options.predictionQuestion ?? meta.learning.predictionQuestion,
    caveats: [...(options.caveats ?? []), ...sanitized.caveats],
    notes: options.notes,
  };
}

function pendulumDemo(prompt: string, difficulty?: Difficulty): ExperimentConfig {
  const meta = getSimulation('simple_pendulum')!;
  const p: ParameterValues = { ...meta.defaultParams };
  const caveats: string[] = [];
  const lower = prompt.toLowerCase();
  const earth = /\bearth\b/.test(lower);
  const moon = /\bmoon\b|\blunar\b/.test(lower);
  const mars = /\bmars\b/.test(lower);
  const jupiter = /\bjupiter\b/.test(lower);
  const environments = [earth, moon, mars, jupiter].filter(Boolean).length;
  const comparing = /compare|versus|\bvs\b|two oscillat|both|side[\s-]by[\s-]side/.test(lower);
  let title = 'Simple Pendulum Experiment';
  let prediction: string | undefined;

  if (environments >= 2 || (comparing && environments >= 1)) {
    p.gravity = moon ? 1.62 : mars ? 3.71 : jupiter ? 24.79 : 9.81;
    title = moon && earth ? 'Pendulum: Earth vs Moon' : 'Comparing Pendulum Oscillations';
    caveats.push(
      'The laboratory loads one configuration at a time. Open Compare to run Earth and the Moon side by side with synchronised playback.',
    );
    prediction = 'Which pendulum has the longer period — the one on Earth or the one on the Moon — and by what factor?';
  } else if (comparing) {
    title = 'Comparing Pendulum Oscillations';
    caveats.push('The laboratory loads one pendulum at a time. Open Compare to run two configurations side by side with synchronised playback, or change gravity in the controls.');
    prediction = 'Which pendulum has the longer period — one with stronger gravity or one with weaker gravity — and by what factor?';
  } else if (moon) {
    p.gravity = 1.62;
    title = 'Pendulum on the Moon';
    prediction = 'Will the pendulum swing faster or slower on the Moon than on Earth, and by what factor?';
  } else if (mars) {
    p.gravity = 3.71;
    title = 'Pendulum on Mars';
    prediction = 'How does the period on Mars compare with the same pendulum on Earth?';
  } else if (jupiter) {
    p.gravity = 24.79;
    title = 'Pendulum on Jupiter';
  } else if (/damp|friction|air resistance/.test(lower)) {
    p.damping = 0.2;
    title = 'Damped Pendulum';
  } else if (/large angle|nonlinear|amplitude/.test(lower)) {
    p.initialAngle = 75;
    title = 'Large-Amplitude Pendulum';
  }

  const length = firstNumber(prompt, /(?:length(?:\s+of)?\s*)?(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)\b(?!\s*\/)/i);
  if (length !== undefined) p.length = length;
  const angle = firstNumber(prompt, /(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)(?![A-Za-z])/i);
  if (angle !== undefined) p.initialAngle = angle;
  const mass = firstNumber(prompt, /(\d+(?:\.\d+)?)\s*kg\b/i);
  if (mass !== undefined) p.mass = mass;
  const objectives = meta.learning.objectives.slice(0, 3);
  if (environments >= 2) objectives.push('Compare how gravitational acceleration changes the period.');

  return makeConfig('simple_pendulum', p, difficulty, {
    title,
    objectives,
    predictionQuestion: prediction,
    caveats,
  });
}

function waveDemo(prompt: string, difficulty?: Difficulty): ExperimentConfig {
  const meta = getSimulation('wave_interference')!;
  const p: ParameterValues = { ...meta.defaultParams };
  const lower = prompt.toLowerCase();
  const caveats: string[] = [];
  let title = 'Wave Interference';
  let prediction: string | undefined;

  const freqMatches = [...prompt.matchAll(/(\d+(?:\.\d+)?)\s*hz\b/gi)].map((m) => Number(m[1]));
  if (/beat/.test(lower) || /different frequenc|slightly different/.test(lower)) {
    p.frequency1 = 1.0;
    p.frequency2 = 0.8;
    title = 'Beats from Two Frequencies';
    prediction = 'The two frequencies differ by 0.2 Hz. How many times per second will the resultant envelope rise and fall?';
  } else if (freqMatches.length >= 2) {
    p.frequency1 = freqMatches[0];
    p.frequency2 = freqMatches[1];
    title = 'Wave Interference with Custom Frequencies';
  } else if (freqMatches.length === 1) {
    p.frequency1 = freqMatches[0];
    p.frequency2 = freqMatches[0];
  }

  const explicitPhase = firstNumber(prompt, /(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)/i);
  if (explicitPhase !== undefined) {
    p.phaseDiff = ((explicitPhase % 360) + 360) % 360;
    title = `Wave Interference at ${p.phaseDiff}° Phase Difference`;
  } else if (/constructive|in[\s-]phase|reinforc/.test(lower)) {
    p.phaseDiff = 0;
    title = 'Constructive Wave Interference';
    prediction = 'Two equal waves arrive in phase. What resultant amplitude do you expect compared with a single wave?';
  } else if (/destructive|out[\s-]of[\s-]phase|cancel/.test(lower)) {
    p.phaseDiff = 180;
    title = 'Destructive Wave Interference';
    prediction = 'Two equal 2 m waves arrive 180° out of phase. What will the resultant amplitude be?';
  } else if (/quadrature|90°|right angle/.test(lower)) {
    p.phaseDiff = 90;
    title = 'Waves in Quadrature';
  }

  if (/amplitude/.test(lower)) {
    const amps = [...prompt.matchAll(/(\d+(?:\.\d+)?)\s*m\b(?!\s*\/)/gi)].map((m) => Number(m[1]));
    if (amps.length >= 2) {
      p.amplitude1 = amps[0];
      p.amplitude2 = amps[1];
    } else if (amps.length === 1) {
      p.amplitude1 = amps[0];
      p.amplitude2 = amps[0];
    }
  }
  const speed = firstNumber(prompt, /(\d+(?:\.\d+)?)\s*m\/s\b/i);
  if (speed !== undefined) p.waveSpeed = speed;

  return makeConfig('wave_interference', p, difficulty, {
    title,
    predictionQuestion: prediction,
    caveats,
  });
}

function orbitalDemo(prompt: string, difficulty?: Difficulty): ExperimentConfig {
  const meta = getSimulation('orbital_mechanics')!;
  const p: ParameterValues = { ...meta.defaultParams };
  const lower = prompt.toLowerCase();
  const caveats: string[] = [];
  let title = 'Orbital Mechanics';
  let prediction: string | undefined;

  if (/\bmars\b/.test(lower)) {
    p.centralMass = 0.107;
    p.initialDistance = 1;
    p.initialVelocity = round(circularSpeed(0.107, 1) / 1000, 3);
    title = 'Mars-like Circular Orbit';
  }
  const mass = firstNumber(prompt, /(\d+(?:\.\d+)?)\s*(?:earth masses?|m⊕|m_?earth)\b/i);
  if (mass !== undefined) p.centralMass = mass;
  const distanceTen7 = firstNumber(prompt, /(\d+(?:\.\d+)?)\s*(?:×|x|\*)?\s*10\s*(?:\^|\*\*)?\s*7\s*(?:m\b)?/i);
  const distanceKm = firstNumber(prompt, /(\d[\d,]*)\s*km\b/i);
  if (distanceTen7 !== undefined) {
    p.initialDistance = distanceTen7;
  } else if (distanceKm !== undefined) {
    p.initialDistance = distanceKm / 10000; // 10^7 m = 10,000 km
  }
  const explicitV = firstNumber(prompt, /(\d+(?:\.\d+)?)\s*km\/s\b/i);
  if (explicitV !== undefined) {
    p.initialVelocity = explicitV;
  } else if (/escape|unbound|hyperbol|parabol/.test(lower)) {
    p.initialVelocity = 7;
    title = 'Escape Trajectory';
    prediction = 'At 7 km/s from 2×10⁷ m, is the satellite’s specific orbital energy positive or negative? Will it return?';
  } else if (/ellipt/.test(lower)) {
    p.initialVelocity = 3.3;
    title = 'Elliptical Orbit';
  } else if (/circular|satellite|orbit/.test(lower) && !/mars/.test(lower)) {
    p.initialVelocity = round(circularSpeed(Number(p.centralMass), Number(p.initialDistance)) / 1000, 3);
    title = 'Circular Orbit';
  }
  if (/compare|two orbits|circular and elliptical/.test(lower)) {
    caveats.push('The laboratory loads one orbit at a time. Open Compare to place the circular and elliptical cases side by side.');
  }
  return makeConfig('orbital_mechanics', p, difficulty, {
    title,
    predictionQuestion: prediction,
    caveats,
  });
}

function matrixDemo(prompt: string, difficulty?: Difficulty): ExperimentConfig {
  const p: ParameterValues = { ...getSimulation('matrix_transformations')!.defaultParams };
  const lower = prompt.toLowerCase();
  let title = 'Matrix Transformations';
  let caveats: string[] = [];

  if (/reflect/.test(lower)) {
    if (/y\s*=\s*x|swap|diagonal/.test(lower)) {
      Object.assign(p, { a: 0, b: 1, c: 1, d: 0 });
      title = 'Reflection Across y = x';
    } else if (/y[\s-]?axis/.test(lower)) {
      Object.assign(p, { a: -1, b: 0, c: 0, d: 1 });
      title = 'Reflection Across the y-axis';
    } else if (/origin|180/.test(lower)) {
      Object.assign(p, { a: -1, b: 0, c: 0, d: -1 });
      title = 'Rotation by 180° (Point Reflection)';
    } else {
      Object.assign(p, { a: 1, b: 0, c: 0, d: -1 });
      title = 'Reflection Across the x-axis';
    }
  } else if (/rotat/.test(lower) || /(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)/.test(lower)) {
    const angle = firstNumber(prompt, /(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)/i) ?? 30;
    const rad = (angle * Math.PI) / 180;
    Object.assign(p, { a: round(Math.cos(rad), 3), b: round(-Math.sin(rad), 3), c: round(Math.sin(rad), 3), d: round(Math.cos(rad), 3) });
    title = `Rotation by ${angle}°`;
    caveats = ['A pure rotation has complex eigenvalues, so no real eigenvector is drawn; the transformed grid itself shows the rotation.'];
  } else if (/shear/.test(lower)) {
    Object.assign(p, { a: 1, b: 1, c: 0, d: 1 });
    title = 'Area-Preserving Shear';
  } else if (/singular|projection|collapse|rank\s*1|zero determinant/.test(lower)) {
    Object.assign(p, { a: 1, b: 0, c: 0, d: 0 });
    title = 'Singular Projection onto the x-axis';
  } else if (/scal|stretch|enlarge|shrink|compress/.test(lower)) {
    const factors = [...prompt.matchAll(/(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
    const sx = factors.length >= 2 ? factors[0] : 1.5;
    const sy = factors.length >= 2 ? factors[1] : 0.5;
    Object.assign(p, { a: sx, b: 0, c: 0, d: sy });
    title = `Scaling by ${sx} in x and ${sy} in y`;
  } else if (/eigen/.test(lower)) {
    Object.assign(p, { a: 2, b: 1, c: 0, d: 1 });
    title = 'Eigen-directions of a Matrix';
  }
  return makeConfig('matrix_transformations', p, difficulty, { title, caveats });
}

function gradientDemo(prompt: string, difficulty?: Difficulty): ExperimentConfig {
  const meta = getSimulation('gradient_descent')!;
  const p: ParameterValues = { ...meta.defaultParams };
  const lower = prompt.toLowerCase();
  const doubleWell = /double[\s-]?well|non[\s-]?convex|two minima|multiple minima|local minim|two wells/.test(lower);
  let title = 'Gradient Descent';
  let prediction: string | undefined;

  if (doubleWell) {
    p.lossFunction = 'double_well';
    p.initialX = -1.6;
    p.learningRate = 0.2;
    title = 'Gradient Descent in a Double Well';
  }
  const explicitLr = firstNumber(prompt, /(?:learning rate|learning-rate|step size|eta|η)\s*(?:of|is|=|:|to)?\s*(-?\d+(?:\.\d+)?)/i);
  if (explicitLr !== undefined) {
    p.learningRate = explicitLr;
  } else if (/slow|tiny|very small|small learning/.test(lower)) {
    p.learningRate = 0.05;
    title = 'Gradient Descent: Slow Convergence';
  } else if (/overshoot|oscillat|zigzag|zig-zag/.test(lower)) {
    p.learningRate = 1.2;
    title = 'Gradient Descent: Overshooting';
  } else if (/diverg|explode|unstable|too large/.test(lower)) {
    p.learningRate = 2.1;
    title = 'Gradient Descent: Divergence';
  }
  const startX = firstNumber(prompt, /(?:start(?:ing)?(?:\s+(?:at|from|position|x0?))?|initial(?:\s+position)?|x0?)\s*(?:=|at|of|:|is)?\s*(-?\d+(?:\.\d+)?)/i);
  if (startX !== undefined) {
    p.initialX = startX;
    if (doubleWell) p.initialX = floatOr(startX);
  }
  const iterations = firstNumber(prompt, /(\d+)\s*iterations?\b/i);
  if (iterations !== undefined) p.maxIterations = iterations;
  if (/diverge|explode/.test(lower)) {
    prediction = 'The learning rate is above the stability limit. Will the loss shrink toward the minimum or grow without bound?';
  } else if (/overshoot|oscillat/.test(lower)) {
    prediction = 'The learning rate is between 1 and 2. Will the iterates overshoot the minimum, and will they still converge?';
  } else if (doubleWell) {
    prediction = 'Starting at x = −1.6, which minimum will gradient descent settle into? Could a larger step jump to the other one?';
  }
  return makeConfig('gradient_descent', p, difficulty, { title, predictionQuestion: prediction });
}

function floatOr(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function kmeansDemo(prompt: string, difficulty?: Difficulty): ExperimentConfig {
  const meta = getSimulation('kmeans_clustering')!;
  const p: ParameterValues = { ...meta.defaultParams };
  const lower = prompt.toLowerCase();
  let title = 'K-Means Clustering';
  let prediction: string | undefined;

  const k = firstNumber(prompt, /k\s*=\s*(\d+)/i) ?? firstNumber(prompt, /(\d+)\s*(?:clusters?|groups?|centroids?)/i);
  if (k !== undefined) p.clusters = k;
  const n = firstNumber(prompt, /(\d+)\s*(?:data\s*)?(?:points?|samples?|observations?|rows?)\b/i);
  if (n !== undefined) p.points = n;
  if (/ring|concentric|donut|circle/.test(lower)) {
    p.distribution = 'rings';
    title = 'K-Means on Concentric Rings';
    prediction = 'The points form two concentric rings. Can k-means with k = 2 separate the inner ring from the outer ring using straight boundaries?';
  } else if (/elongat|stretch|long clouds?|anisotropic/.test(lower)) {
    p.distribution = 'elongated';
    title = 'K-Means on Elongated Clouds';
  } else if (/uniform|square|randomly scattered|no obvious groups/.test(lower)) {
    p.distribution = 'uniform';
    title = 'K-Means on a Uniform Square';
  }
  if (/random(?:ly)?\s+initial|random init|forgy|random seeding/.test(lower)) p.initMethod = 'random';
  const seed = firstNumber(prompt, /seed\s*(?:=|of|:)?\s*(\d+)/i);
  if (seed !== undefined) p.seed = seed;
  const iterations = firstNumber(prompt, /(\d+)\s*iterations?\b/i);
  if (iterations !== undefined) p.maxIterations = iterations;
  if (/compare|k\s*=\s*\d+\s*(?:and|vs)\s*k?\s*=?\s*\d+/.test(lower)) {
    // The Compare page handles this; no caveat needed beyond pointing it out.
    const caveat = 'Open Compare to run two different values of k on the same dataset side by side.';
    return makeConfig('kmeans_clustering', p, difficulty, { title, predictionQuestion: prediction, caveats: [caveat] });
  }
  return makeConfig('kmeans_clustering', p, difficulty, { title, predictionQuestion: prediction });
}

function functionDemo(prompt: string, difficulty?: Difficulty): ExperimentConfig {
  const meta = getSimulation('function_explorer')!;
  const p: ParameterValues = { ...meta.defaultParams };
  const lower = prompt.toLowerCase();
  let title = 'Function Explorer';
  let caveat: string | undefined;

  const fMatch = /f\s*\(\s*x\s*\)\s*=\s*([^\n]+)/i.exec(prompt);
  let customSet = false;
  if (fMatch) {
    let expression = fMatch[1].split(/\s+(?:and|show|plot|with|for|from|on)\s+/i)[0].trim().replace(/[.;]+$/, '');
    if (expression.length > 120) expression = expression.slice(0, 120);
    // People often write 4x or 2(x + 1); the parser requires explicit '*', so normalise those products safely.
    const normalised = expression
      .replace(/(\d)\s*([a-dxX(])/g, '$1*$2')
      .replace(/\)\s*([a-dxX0-9(])/g, ')*$1');
    const candidate = validateExpression(expression).valid ? expression : validateExpression(normalised).valid ? normalised : '';
    if (candidate) {
      p.family = 'custom';
      p.expression = candidate;
      title = `Explore f(x) = ${candidate}`;
      customSet = true;
    } else if (expression) {
      caveat = `The expression "${expression.slice(0, 60)}" could not be parsed safely, so the Sine preset was loaded instead. Edit the custom expression in the laboratory to try a supported form.`;
    }
  }
  if (!customSet) {
    if (/cubic|polynomial of degree 3/.test(lower)) {
      Object.assign(p, { family: 'cubic', a: 0.2, b: 0, c: -1, d: 0, domainMin: -4, domainMax: 4, x0: 1.5 });
      title = 'Cubic Function Explorer';
    } else if (/quadratic|parabola|x\^2|x²|square function/.test(lower)) {
      Object.assign(p, { family: 'quadratic', a: 1, b: -2, c: 0, d: 0.5, domainMin: -3, domainMax: 5, x0: 1 });
      title = 'Quadratic Function Explorer';
    } else if (/exponential|growth|decay|e\^x/.test(lower)) {
      Object.assign(p, { family: 'exponential', a: 1, b: 0.5, c: 0, d: 0, domainMin: -4, domainMax: 4, x0: 1 });
      title = 'Exponential Function Explorer';
    } else if (/sine|sin\(|cosine|cos\(|trig|wave function/.test(lower)) {
      title = 'Trigonometric Function Explorer';
    }
  }
  const domain = /(?:from|on|over)\s*(-?\d+(?:\.\d+)?)\s*(?:to|and)\s*(-?\d+(?:\.\d+)?)/i.exec(prompt);
  if (domain) {
    p.domainMin = Number(domain[1]);
    p.domainMax = Number(domain[2]);
  }
  const x0 = firstNumber(prompt, /(?:at\s+)?x\s*=\s*(-?\d+(?:\.\d+)?)/i);
  if (x0 !== undefined) p.x0 = x0;
  return makeConfig('function_explorer', p, difficulty, {
    title,
    caveats: caveat ? [caveat] : undefined,
  });
}

function unsupportedConfig(prompt: string, subject: string | undefined, difficulty?: Difficulty, description?: string): ExperimentConfig {
  const fallbackDifficulty: Difficulty = difficulty ?? 'intermediate';
  return {
    status: 'unsupported',
    simulationId: null,
    title: 'That simulation is not available yet',
    description:
      description ??
      'SimuVerse AI does not currently include an implemented simulation for that request. No substitute experiment was loaded. Explore the available laboratories below, or describe a related experiment that one of them supports.',
    parameters: {},
    difficulty: fallbackDifficulty,
    learningObjectives: [],
    predictionQuestion: '',
    suggestions: suggestionsFor(prompt, subject),
    caveats: [],
    notes: ['The offline demo matcher only returns experiments that are actually implemented and tested.'],
  };
}

/**
 * Deterministic offline experiment planner. It uses explicit keyword rules and
 * numeric extraction, chooses only registry entries, and returns an honest
 * "unsupported" result when no implemented lab genuinely fits the request.
 */
export function generateDemoExperiment(input: DemoGenerateInput): ExperimentConfig {
  const prompt = input.prompt.trim();
  const lower = prompt.toLowerCase();
  if (prompt.length < 3) return unsupportedConfig(prompt, input.subject, input.difficulty);
  const subject = input.subject && input.subject !== 'any' ? input.subject : undefined;

  if (/standing\s+waves?/.test(lower) && !/interfer|superposition|constructive|destructive|beat/.test(lower)) {
    return unsupportedConfig(
      prompt,
      subject ?? 'physics',
      input.difficulty,
      'Standing waves in a fixed cavity are not currently simulated. The Wave Interference lab models two travelling waves in the same direction; it does not reproduce nodes of a standing-wave resonator, so it has not been substituted here.',
    );
  }

  if (/k[\s-]?means|kmeans|cluster(?:ing|s|ed)?\b|centroids?|unsupervised/.test(lower)) {
    return kmeansDemo(prompt, input.difficulty);
  }
  if (/gradient\s+descent|learning[\s-]rate|loss\s+function|optimis|optimiz|double[\s-]?well|overshoot|diverge|converg|backprop|\bgradient\b/.test(lower)) {
    return gradientDemo(prompt, input.difficulty);
  }
  if (/interfer|superposition|constructive|destructive|\bbeats?\b|wavelength|two (?:travelling |traveling )?waves?|\bwaves?\b/.test(lower)) {
    return waveDemo(prompt, input.difficulty);
  }
  if (/pendulum|simple harmonic|oscillat|grandfather clock|period of (?:a |the )?swing|\bswing\b/.test(lower)) {
    return pendulumDemo(prompt, input.difficulty);
  }
  if (/orbit|satellite|kepler|spacecraft|escape velocity|circular speed|orbital/.test(lower)) {
    return orbitalDemo(prompt, input.difficulty);
  }
  if (/matrix|matrices|linear transform|transformation matrix|rotation matrix|reflection|shear|eigenvalue|eigenvector|determinant|basis vector|coordinate grid|rotate a (?:2d|two-dimensional)/.test(lower)) {
    return matrixDemo(prompt, input.difficulty);
  }
  if (/function|parabola|quadratic|cubic|polynomial|trigonometric|\bsine\b|\bcosine\b|exponential|derivative|tangent|integral|critical point|\broots?\b|f\s*\(\s*x\s*\)/.test(lower)) {
    return functionDemo(prompt, input.difficulty);
  }
  return unsupportedConfig(prompt, subject, input.difficulty);
}

/* ----------------------------------------------------------------------------
 * Deterministic offline Copilot
 * ------------------------------------------------------------------------- */

function paramList(meta: RegisteredSimulation, params: ParameterValues): string {
  const parts: string[] = [];
  for (const spec of meta.parameters) {
    if (spec.visibleWhen && !spec.visibleWhen(params)) continue;
    if (spec.kind === 'text') continue;
    parts.push(`${spec.label} = ${formatParamValue(spec, params[spec.key])}${spec.unit ? ' ' + spec.unit : ''}`);
  }
  return parts.join('; ');
}

function measureText(m: { label: string; value: string; unit?: string }): string {
  return `${m.label}: ${m.value}${m.unit ? ' ' + m.unit : ''}`;
}

function keyMeasurements(result: SimulationResult, count = 3): string {
  return result.measurements.slice(0, count).map((m) => `• ${measureText(m)}`).join('\n');
}

function levelLine(difficulty: Difficulty, meta: RegisteredSimulation): string {
  if (difficulty === 'advanced') {
    return `Advanced lens: every number above comes from an idealised model. Check the assumption "${meta.learning.assumptions[0]}" before extending the conclusion to a real system.`;
  }
  if (difficulty === 'beginner') {
    return 'Beginner tip: change one slider at a time, predict the direction of the change first, and watch which measurement responds.';
  }
  return 'Next step: change one parameter and use the measured values above to test whether your reasoning holds.';
}

function followUpsFor(action: CopilotAction, meta: RegisteredSimulation): string[] {
  switch (action) {
    case 'explain':
      return ['Explain the mathematics behind this', 'What should I try next?', 'What is a common misconception here?'];
    case 'math':
      return ['Interpret the graph for me', 'Generate a quiz on this', 'Explain this experiment simply'];
    case 'predict':
      return ['Explain this experiment', 'Suggest an interesting experiment', 'What assumptions matter most?'];
    case 'graph':
      return ['Explain the mathematics behind this', 'What should I try next?', 'Predict what happens if I change a parameter'];
    case 'suggest':
      return ['Explain this experiment', 'Generate a quiz on this', 'What real-world systems use this?'];
    case 'quiz':
      return ['Reveal the key idea for question 1', 'Give me a different challenge', 'Explain the mathematics behind this'];
    case 'misconceptions':
      return ['Explain this experiment', 'Generate a quiz on this', 'What real-world systems use this?'];
    case 'real-world':
      return ['Suggest an interesting experiment', 'Explain the mathematics behind this', 'Generate a quiz on this'];
    default:
      return [`Ask about ${meta.shortTitle}`, 'Explain this experiment', 'Explain the mathematics behind this'];
  }
}

function inferCopilotAction(question: string): CopilotAction {
  const q = question.toLowerCase();
  if (/misconception|myth|wrong idea|common mistake/.test(q)) return 'misconceptions';
  if (/real[\s-]?world|application|used in|example in real life|engineering|industry/.test(q)) return 'real-world';
  if (/quiz|test me|question(s)? to check|practice question/.test(q)) return 'quiz';
  if (/suggest|what should i (try|do)|interesting experiment|which experiment/.test(q)) return 'suggest';
  if (/predict|what (will|would) happen|what if|if i (change|increase|decrease|double|halve)/.test(q)) return 'predict';
  if (/graph|chart|axis|plot|curve|read the/.test(q)) return 'graph';
  if (/derive|derivation|formula|equation|math|mathematic|why does the formula/.test(q)) return 'math';
  if (/explain|how does|overview|what is this|background|objective/.test(q)) return 'explain';
  return 'ask';
}

function predictAnswer(meta: RegisteredSimulation, params: ParameterValues, result: SimulationResult): { answer: string; uncertainty: string } {
  const base = meta.compute(meta.defaultParams);
  const paramDiffs: string[] = [];
  for (const spec of meta.parameters) {
    if (spec.visibleWhen && !spec.visibleWhen(params)) continue;
    const current = params[spec.key];
    const initial = meta.defaultParams[spec.key];
    if (current !== undefined && initial !== undefined && current !== initial) {
      paramDiffs.push(`${spec.label} from ${formatParamValue(spec, initial)}${spec.unit ? ' ' + spec.unit : ''} to ${formatParamValue(spec, current)}${spec.unit ? ' ' + spec.unit : ''}`);
    }
  }
  const baseByLabel = new Map(base.measurements.map((m) => [m.label, m]));
  const changes = result.measurements
    .filter((m) => {
      const b = baseByLabel.get(m.label);
      return b && (b.value !== m.value || b.unit !== m.unit);
    })
    .slice(0, 4);
  let answer: string;
  if (paramDiffs.length === 0) {
    answer = `Your current parameters match the default experiment, so the verified engine reports no change to predict yet. The current readings are:\n${keyMeasurements(result, 4)}\n\nPick one parameter, decide whether it should raise or lower a measurement, and change only that slider. The Predict stage of the learning cycle is designed for exactly this.`;
  } else if (changes.length === 0) {
    answer = `You changed ${paramDiffs.join('; ')}. Within the precision shown, the headline measurements have not changed from the default run. That can happen when the change is small or affects only a derived quantity; inspect the graphs and the detailed readouts.\n\nCurrent readings:\n${keyMeasurements(result, 4)}`;
  } else {
    const measuredChanges = changes
      .map((m) => {
        const b = baseByLabel.get(m.label)!;
        return `• ${m.label}: ${b.value}${b.unit ? ' ' + b.unit : ''} → ${m.value}${m.unit ? ' ' + m.unit : ''}`;
      })
      .join('\n');
    answer = `Using the deterministic engine, these are the actual shifts relative to the default experiment after changing ${paramDiffs.join('; ')}:\n${measuredChanges}\n\nThe engine’s own summary of the current run is: ${result.summary}`;
  }
  return {
    answer,
    uncertainty:
      'This is a deterministic comparison of two computed runs, not a live AI forecast. It describes what the idealised model does at these settings; it does not prove the same magnitude in a physical apparatus.',
  };
}

/**
 * Locally authored, context-grounded Copilot reply. It only quotes numbers from
 * the supplied SimulationResult and from a comparison with the default run.
 */
export function demoCopilot(
  meta: RegisteredSimulation,
  params: ParameterValues,
  result: SimulationResult,
  difficulty: Difficulty,
  actionInput: string | undefined,
  question: string,
): CopilotReply {
  const requested = (actionInput ?? 'ask') as CopilotAction;
  const action: CopilotAction = COPILOT_ACTIONS.includes(requested) && requested !== 'ask' ? requested : inferCopilotAction(question);
  const followUpQuestions = followUpsFor(action, meta);
  const readings = keyMeasurements(result, 4);
  let answer = '';
  let uncertainty: string | undefined;

  if (action === 'explain') {
    answer = `${meta.learning.overview}\n\nCurrent experiment: ${result.summary}\n\nKey computed values\n${readings}\n\nThe engine is using these parameters: ${paramList(meta, params)}.`;
  } else if (action === 'math') {
    const formulas = meta.learning.formulas
      .map((f) => `${f.label}\n$$${f.latex}$$${f.note ? `\n${f.note}` : ''}`)
      .join('\n\n');
    answer = `These are the relations the engine actually uses for ${meta.title}:\n\n${formulas}\n\nApplied to your run: ${result.summary}`;
  } else if (action === 'predict') {
    const predicted = predictAnswer(meta, params, result);
    answer = predicted.answer;
    uncertainty = predicted.uncertainty;
  } else if (action === 'graph') {
    if (result.graphs.length === 0) {
      answer = `${meta.title} has no separate chart: the canvas itself is the graph. Here, the grid is the domain and the transformed grid is the image — read the basis arrows, the unit square and any eigenvector lines as the visual variables.\n\nWhat the current matrix shows: ${result.summary}\n\nKey computed values\n${readings}`;
    } else {
      const graphText = result.graphs
        .map((g) => `• ${g.title}: ${g.description ?? 'Read the axes and legend before comparing.'} (x-axis: ${g.xLabel}; y-axis: ${g.yLabel}.)`)
        .join('\n');
      answer = `How to read the graphs in this run:\n${graphText}\n\nLink to the numbers: ${readings}\n\n${result.summary}`;
    }
  } else if (action === 'suggest') {
    const presets = meta.presets
      .slice(0, 5)
      .map((p) => `• ${p.label}${p.description ? ` — ${p.description}` : ''}`)
      .join('\n');
    answer = `Try one of these built-in presets, then change a single parameter to isolate its effect:\n${presets}\n\nA focused challenge: ${meta.learning.challenge}\n\nCompare what you predict with the measured values shown under the canvas; the Predict → Reflect cycle helps you notice the difference.`;
  } else if (action === 'quiz') {
    const misconception = meta.learning.misconceptions[0];
    answer = `Conceptual check — answer in your own words first:\n\n1. ${meta.learning.predictionQuestion}\n\n2. A classmate says: “${misconception.myth}” Using this simulation and the measured value ${measureText(result.measurements[0])}, explain what is wrong with that claim.\n\n3. ${meta.learning.challenge}\n\nUse the Predict stage to commit to an answer before running the experiment; then compare your reasoning with the computed measurements.`;
  } else if (action === 'misconceptions') {
    const list = meta.learning.misconceptions
      .map((m) => `• Myth: ${m.myth}\n  Reality: ${m.truth}`)
      .join('\n\n');
    answer = `Common misconceptions about ${meta.shortTitle.toLowerCase()} — and what the model shows instead:\n\n${list}\n\nIn your current run: ${measureText(result.measurements[0])}.`;
  } else if (action === 'real-world') {
    const list = meta.learning.realWorld.map((r) => `• ${r}`).join('\n');
    answer = `Where this idea matters outside the laboratory:\n${list}\n\nConnection to your current measurement: ${measureText(result.measurements[0])}. The simulation is an idealised model; real systems add effects listed under the assumptions.`;
  } else {
    // 'ask' fallback: answer directly with context rather than inventing specifics.
    const q = question.trim().slice(0, 180);
    answer = `Here is what I can ground in the current ${meta.title} run. ${q ? `You asked: “${q}”.` : ''}\n\n${result.summary}\n\nKey computed values\n${readings}\n\nModel assumptions that limit this answer\n${meta.learning.assumptions.slice(0, 2).map((a) => `• ${a}`).join('\n')}\n\nFor a more targeted reply, try one of the quick actions (explain, mathematics, predict, graph) or ask about a specific parameter.`;
    uncertainty = 'The offline Copilot matches questions with locally authored explanations and the computed measurements above; it does not use a live language model.';
  }

  answer = `${answer}\n\n${levelLine(difficulty, meta)}`;
  return { answer, followUpQuestions, uncertainty };
}
