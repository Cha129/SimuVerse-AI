import type { SimulationMeta } from '../types';
import { simulateFunction, type FunctionFamily } from './engine';
import { validateExpression } from './parser';

export const functionMeta: SimulationMeta = {
  id: 'function_explorer',
  title: 'Function Explorer',
  shortTitle: 'Functions',
  tagline: 'See a function, its slope and its accumulated area together.',
  description:
    'Plot quadratics, cubics, trigonometric and exponential functions. Adjust coefficients to move the curve, then explore the tangent, derivative, roots and the area under the curve.',
  category: 'mathematics',
  difficulty: 'beginner',
  tags: ['Calculus', 'Derivatives', 'Integrals', 'Functions'],
  icon: 'LineChart',
  playbackMode: 'static',
  previewAt: 0.5,
  parameters: [
    {
      key: 'family',
      label: 'Function family',
      description: 'Choose a preset family or write your own expression using x, a, b, c, d and the allowed functions.',
      kind: 'select',
      default: 'sine',
      options: [
        { label: 'Trigonometric: a·sin(bx + c) + d', value: 'sine' },
        { label: 'Quadratic: ax² + bx + c', value: 'quadratic' },
        { label: 'Cubic: ax³ + bx² + cx + d', value: 'cubic' },
        { label: 'Exponential: a·e^(bx) + c', value: 'exponential' },
        { label: 'Custom safe expression', value: 'custom' },
      ],
      derived: (p) => {
        const f = String(p.family);
        if (f === 'quadratic') return `f(x) = ${Number(p.a)}x² + ${Number(p.b)}x + ${Number(p.c)}`;
        if (f === 'cubic') return `f(x) = ${Number(p.a)}x³ + ${Number(p.b)}x² + ${Number(p.c)}x + ${Number(p.d)}`;
        if (f === 'sine') return `f(x) = ${Number(p.a)}·sin(${Number(p.b)}x + ${Number(p.c)}) + ${Number(p.d)}`;
        if (f === 'exponential') return `f(x) = ${Number(p.a)}·e^(${Number(p.b)}x) + ${Number(p.c)}`;
        return `f(x) = ${String(p.expression)}`;
      },
    },
    {
      key: 'expression',
      label: 'Custom expression f(x)',
      description: 'Allowed: numbers, x, a, b, c, d, pi, e, + − * / ^, parentheses and sin, cos, tan, asin, acos, atan, sinh, cosh, tanh, exp, ln, log, sqrt, abs. Multiplication must be explicit (2*x, not 2x).',
      kind: 'text',
      default: 'a*x^2 + b*x + c',
      maxLength: 200,
      visibleWhen: (p) => p.family === 'custom',
    },
    {
      key: 'a',
      label: 'Coefficient a',
      description: 'Leading amplitude or scale. For sine it is the amplitude; for a quadratic it controls width and direction.',
      kind: 'slider',
      min: -5,
      max: 5,
      step: 0.1,
      default: 1.5,
      precision: 2,
    },
    {
      key: 'b',
      label: 'Coefficient b',
      description: 'Controls horizontal stretch or growth. For sine it is the angular frequency; for an exponential it is the growth rate.',
      kind: 'slider',
      min: -5,
      max: 5,
      step: 0.1,
      default: 1,
      precision: 2,
    },
    {
      key: 'c',
      label: 'Coefficient c',
      description: 'Phase shift, linear coefficient or constant offset depending on the family.',
      kind: 'slider',
      min: -5,
      max: 5,
      step: 0.1,
      default: 0,
      precision: 2,
    },
    {
      key: 'd',
      label: 'Coefficient d',
      description: 'Vertical offset in the sine and cubic families.',
      kind: 'slider',
      min: -5,
      max: 5,
      step: 0.1,
      default: 0.5,
      precision: 2,
    },
    {
      key: 'domainMin',
      label: 'Domain minimum',
      description: 'Left edge of the plotted x-interval. Must be smaller than the domain maximum.',
      kind: 'slider',
      min: -10,
      max: 10,
      step: 0.5,
      default: -6,
      precision: 1,
    },
    {
      key: 'domainMax',
      label: 'Domain maximum',
      description: 'Right edge of the plotted x-interval. Keep the width at most 40 for a readable sampling.',
      kind: 'slider',
      min: -10,
      max: 10,
      step: 0.5,
      default: 6,
      precision: 1,
    },
    {
      key: 'x0',
      label: 'Point of interest x₀',
      description: 'The tangent point and upper limit of the shaded integral. If x₀ falls outside the domain it is clamped for the calculation.',
      kind: 'slider',
      min: -10,
      max: 10,
      step: 0.1,
      default: 1,
      precision: 1,
    },
  ],
  presets: [
    { id: 'quadratic', label: 'Quadratic', description: 'f(x) = x² − 2x: roots at 0 and 2, vertex at x = 1.', values: { family: 'quadratic', a: 1, b: -2, c: 0, d: 0.5, domainMin: -3, domainMax: 5, x0: 1 } },
    { id: 'cubic', label: 'Cubic', description: 'f(x) = 0.2x³ − x: two turning points and three real roots.', values: { family: 'cubic', a: 0.2, b: 0, c: -1, d: 0, domainMin: -4, domainMax: 4, x0: 1.5 } },
    { id: 'sine', label: 'Sine wave', description: 'f(x) = 1.5 sin(x) + 0.5.', values: { family: 'sine', a: 1.5, b: 1, c: 0, d: 0.5, domainMin: -6, domainMax: 6, x0: 1 } },
    { id: 'exponential', label: 'Exponential growth', description: 'f(x) = e^(0.5x): slope proportional to value.', values: { family: 'exponential', a: 1, b: 0.5, c: 0, d: 0.5, domainMin: -4, domainMax: 4, x0: 1 } },
    { id: 'damped', label: 'Damped oscillation', description: 'A custom safe expression: 1.2 e^(−0.2x) sin(2x).', values: { family: 'custom', expression: 'a*exp(b*x)*sin(c*x)', a: 1.2, b: -0.2, c: 2, d: 0, domainMin: -1, domainMax: 8, x0: 2 } },
  ],
  defaultParams: { family: 'sine', expression: 'a*x^2 + b*x + c', a: 1.5, b: 1, c: 0, d: 0.5, domainMin: -6, domainMax: 6, x0: 1 },
  postValidate: (p) => {
    const errors: string[] = [];
    const xMin = Number(p.domainMin);
    const xMax = Number(p.domainMax);
    if (Number.isFinite(xMin) && Number.isFinite(xMax)) {
      if (xMax - xMin < 0.05) errors.push('Domain minimum must be smaller than domain maximum (minimum width 0.05).');
      if (xMax - xMin > 40) errors.push('Domain width must not exceed 40 units.');
    }
    if (p.family === 'custom') {
      const check = validateExpression(String(p.expression ?? ''));
      if (!check.valid) errors.push(`Invalid custom expression: ${check.error}`);
    }
    return errors;
  },
  compare: {
    enabled: true,
    aLabel: 'Configuration A',
    bLabel: 'Configuration B',
    defaultB: { family: 'quadratic', a: 1, b: -2, c: 0, d: 0.5, domainMin: -3, domainMax: 5, x0: 1 },
    note: 'Compare different functions or the same function with different coefficients and tangent points.',
  },
  learning: {
    overview:
      'A function turns each input x into an output f(x); its graph shows every input–output pair at once. The derivative f′(x) measures the instantaneous rate of change — the slope of the tangent line — while the definite integral adds up signed area under the curve. The Fundamental Theorem of Calculus links the two: differentiating an accumulated area gives the function back. In this explorer the derivative is computed numerically with a central difference, roots and stationary points are located by sign-change brackets and refinement, and the shaded area is evaluated with composite Simpson’s rule. You can also type a custom expression, which is compiled by a small safe parser and never executed as JavaScript.',
    objectives: [
      'Connect changes in a coefficient to the shape, position and steepness of a graph.',
      'Interpret f′(x₀) as the slope of the tangent line and estimate it from the graph.',
      'Use the definite integral as signed area and distinguish area above and below the x-axis.',
      'Relate roots, critical points and the sign of the derivative to the behaviour of the function.',
    ],
    assumptions: [
      'Derivatives are evaluated numerically by a central difference with step 10⁻⁵·max(1, |x|); this is accurate for smooth points but undefined at true singularities.',
      'Roots and critical points are found only inside the displayed domain by scanning a 500-interval grid and refining sign changes; even-multiplicity touches are detected by local minimisation.',
      'The definite integral runs from domainMin to x₀. If the interval crosses a point where f is undefined or unbounded, the integral is reported as not finite instead of being guessed.',
      'Custom expressions are restricted to x, a, b, c, d, pi, e, the four arithmetic operators, powers and a whitelist of named functions. Exponents must be integers for negative bases; multiplication must be written explicitly.',
      'The plotted vertical window and chart clip extreme values so the important shape stays readable; the numerical measurements use the unclipped function values.',
    ],
    formulas: [
      {
        label: 'Derivative (definition)',
        latex: "f'(x) = \\lim_{h\\to 0}\\dfrac{f(x+h)-f(x-h)}{2h}",
        note: 'The explorer evaluates this central difference at h = 10⁻⁵·max(1, |x|).',
      },
      {
        label: 'Tangent line',
        latex: 'y = f(x_0) + f\'(x_0)(x - x_0)',
        note: 'The orange line touches the curve at x₀ and has the same instantaneous slope.',
      },
      {
        label: 'Definite integral',
        latex: '\\int_{x_{\\min}}^{x_0} f(x)\\,dx \\approx \\dfrac{h}{3}\\left[f_0 + f_n + 4\\sum_{\\text{odd}}f_i + 2\\sum_{\\text{even}}f_i\\right]',
        note: 'Composite Simpson’s rule with 2000 subintervals; area below the x-axis counts as negative.',
      },
      {
        label: 'Fundamental Theorem of Calculus',
        latex: '\\dfrac{d}{dx}\\int_a^x f(t)\\,dt = f(x)',
        note: 'The slope of the accumulated-area curve at x is the height of the original function there.',
      },
      {
        label: 'Critical points',
        latex: "f'(x) = 0 \\quad\\text{or}\\quad f'(x)\\ \\text{undefined}",
        note: 'Candidates for local maxima, minima or horizontal inflections; the explorer lists real stationary points in view.',
      },
    ],
    misconceptions: [
      { myth: 'A function is increasing whenever f(x) is positive.', truth: 'Increasing is about the slope f′(x), not the height f(x). A function can be positive and decreasing, or negative and increasing.' },
      { myth: 'The derivative at a point is the same as the value of the function there.', truth: 'f(x₀) is a height; f′(x₀) is a slope. At x = 0 for f(x) = x², the height is 0 and the slope is also 0, but at x = 2 the height is 4 while the slope is 4 — different quantities that happen to coincide numerically there.' },
      { myth: 'The definite integral always equals the geometric area.', truth: 'The definite integral is signed area. Regions below the x-axis contribute negatively; for f(x) = x on [−1, 1] the integral is 0 although the geometric area between the curve and the axis is 1.' },
      { myth: 'Every point where f′(x) = 0 is a maximum or minimum.', truth: 'A zero derivative is only a candidate. For f(x) = x³, f′(0) = 0 but the function keeps increasing through the horizontal inflection; the first-derivative sign change is what identifies an extremum.' },
      { myth: 'Any string can be used as a formula in a graphing tool.', truth: 'Expressions here are parsed by a whitelist grammar; arbitrary JavaScript, unknown names and code execution are rejected. Multiplication must be explicit: 2*x, not 2x.' },
    ],
    realWorld: [
      'Engineers use derivatives to find maximum stress, minimum material cost and optimal control settings.',
      'Physicists obtain velocity and acceleration as derivatives of position; work is the integral of force over displacement.',
      'Economists compare marginal cost (a derivative) with total cost (an accumulated integral) when choosing production levels.',
      'Machine-learning training minimises a loss function by following its negative gradient — the same slope idea shown here in one dimension.',
    ],
    challenge:
      'Load the Quadratic preset (x² − 2x). Predict the x-coordinate of its lowest point before reading the critical-point hint. Then drag x₀ from 0 to 2 and explain why the integral becomes negative and returns to zero at x = 2.',
    predictionQuestion:
      'Pick a point x₀ on the curve and imagine nudging it slightly to the right. Will the tangent line tilt upward or downward — and how can the derivative curve tell you before you move the slider?',
  },
  compute: (params) =>
    simulateFunction({
      family: String(params.family) as FunctionFamily,
      expression: String(params.expression),
      a: Number(params.a),
      b: Number(params.b),
      c: Number(params.c),
      d: Number(params.d),
      domainMin: Number(params.domainMin),
      domainMax: Number(params.domainMax),
      x0: Number(params.x0),
    }),
};
