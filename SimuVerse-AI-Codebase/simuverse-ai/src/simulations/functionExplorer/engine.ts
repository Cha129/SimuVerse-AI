import type { GraphSpec, Measurement, SeriesPoint, SimulationResult } from '../types';
import { compileExpression, validateExpression, type CompiledExpression, type Scope } from './parser';

export type FunctionFamily = 'sine' | 'quadratic' | 'cubic' | 'exponential' | 'custom';

export interface FunctionParams {
  family: FunctionFamily;
  expression: string;
  a: number;
  b: number;
  c: number;
  d: number;
  domainMin: number;
  domainMax: number;
  x0: number;
}

export interface FunctionSample {
  x: number;
  /** NaN where the function is undefined at this sample. */
  f: number;
  /** Central-difference derivative; NaN where it cannot be evaluated. */
  df: number;
}

export interface FunctionData {
  params: FunctionParams;
  resolvedExpression: string;
  samples: FunctionSample[];
  roots: number[];
  criticalPoints: number[];
  x0Used: number;
  fx: number;
  dfx: number;
  integral: number | null;
  integralFrom: number;
  integralTo: number;
  yDomain: [number, number];
  xDomain: [number, number];
  familyLabel: string;
}

export interface FunctionResult extends SimulationResult {
  data: FunctionData;
  roots: number[];
  criticalPoints: number[];
}

export const FAMILY_LABELS: Record<FunctionFamily, string> = {
  sine: 'Trigonometric',
  quadratic: 'Quadratic',
  cubic: 'Cubic polynomial',
  exponential: 'Exponential',
  custom: 'Custom safe expression',
};

function num(n: number): string {
  return Number.isFinite(n) ? `(${n})` : '(0)';
}

export function expressionForFamily(p: Pick<FunctionParams, 'family' | 'expression' | 'a' | 'b' | 'c' | 'd'>): string {
  switch (p.family) {
    case 'quadratic':
      return `a*x^2 + b*x + c`;
    case 'cubic':
      return `a*x^3 + b*x^2 + c*x + d`;
    case 'sine':
      return `a*sin(b*x + c) + d`;
    case 'exponential':
      return `a*exp(b*x) + c`;
    case 'custom':
      return p.expression;
    default:
      return `a*x^2 + b*x + c`;
  }
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

function dedupe(values: number[], tolerance: number): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const out: number[] = [];
  for (const value of sorted) {
    if (!Number.isFinite(value)) continue;
    if (out.length === 0 || Math.abs(value - out[out.length - 1]) > tolerance) out.push(value);
  }
  return out;
}

function bisect(fn: (x: number) => number, lo: number, hi: number, iterations = 60): number | null {
  let fLo = fn(lo);
  let fHi = fn(hi);
  if (!Number.isFinite(fLo) || !Number.isFinite(fHi)) return null;
  if (fLo === 0) return lo;
  if (fHi === 0) return hi;
  if (fLo * fHi > 0) return null;
  let a = lo;
  let b = hi;
  for (let i = 0; i < iterations; i += 1) {
    const mid = 0.5 * (a + b);
    const fMid = fn(mid);
    if (!Number.isFinite(fMid)) return null;
    if (fMid === 0 || b - a < 1e-13 * Math.max(1, Math.abs(mid))) return mid;
    if (fLo * fMid <= 0) {
      b = mid;
      fHi = fMid;
    } else {
      a = mid;
      fLo = fMid;
    }
  }
  return 0.5 * (a + b);
}

/** Golden-section minimisation of |fn| over [lo, hi]. */
function minimiseAbs(fn: (x: number) => number, lo: number, hi: number, iterations = 48): { x: number; value: number } {
  const phi = (Math.sqrt(5) - 1) / 2;
  let a = lo;
  let b = hi;
  let c = b - phi * (b - a);
  let d = a + phi * (b - a);
  const absAt = (x: number) => {
    const v = fn(x);
    return Number.isFinite(v) ? Math.abs(v) : Number.POSITIVE_INFINITY;
  };
  let fc = absAt(c);
  let fd = absAt(d);
  for (let i = 0; i < iterations; i += 1) {
    if (fc < fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - phi * (b - a);
      fc = absAt(c);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + phi * (b - a);
      fd = absAt(d);
    }
  }
  const x = 0.5 * (a + b);
  return { x, value: absAt(x) };
}

function quantile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const idx = clamp(q, 0, 1) * (values.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const t = idx - lo;
  return values[lo] * (1 - t) + values[hi] * t;
}

/**
 * Numerically evaluate f, f′, roots, critical points and the definite integral.
 * The engine only ever evaluates the expression through the safe parser.
 */
export function simulateFunction(params: FunctionParams): FunctionResult {
  const family = params.family;
  if (!['sine', 'quadratic', 'cubic', 'exponential', 'custom'].includes(family)) {
    throw new RangeError('Unknown function family.');
  }
  const a = Number(params.a);
  const b = Number(params.b);
  const c = Number(params.c);
  const d = Number(params.d);
  const xMin = Number(params.domainMin);
  const xMax = Number(params.domainMax);
  const requestedX0 = Number(params.x0);
  if (![a, b, c, d, xMin, xMax, requestedX0].every(Number.isFinite)) {
    throw new RangeError('Function parameters must all be finite.');
  }
  if (xMax - xMin < 0.05) throw new RangeError('Domain must have a width of at least 0.05.');
  if (xMax - xMin > 40) throw new RangeError('Domain width must not exceed 40.');
  const resolvedExpression = expressionForFamily({ family, expression: params.expression, a, b, c, d });
  const compiled: CompiledExpression = compileExpression(resolvedExpression);
  const scopeBase: Scope = { a, b, c, d };
  const f = (x: number): number => compiled.evaluate({ ...scopeBase, x });
  const span = xMax - xMin;
  const x0Used = clamp(requestedX0, xMin, xMax);

  const hFor = (x: number) => 1e-5 * Math.max(1, Math.abs(x));
  const df = (x: number): number => {
    const h = hFor(x);
    const fp = f(x + h);
    const fm = f(x - h);
    if (Number.isFinite(fp) && Number.isFinite(fm)) return (fp - fm) / (2 * h);
    return Number.NaN;
  };
  const dfOneSided = (x: number): number => {
    // Fall back to one-sided differences near a domain boundary.
    const h = 1e-5 * Math.max(1, Math.abs(x));
    const f0 = f(x);
    const fp = f(x + h);
    const fm = f(x - h);
    if (Number.isFinite(f0) && Number.isFinite(fp)) return (fp - f0) / h;
    if (Number.isFinite(f0) && Number.isFinite(fm)) return (f0 - fm) / h;
    return Number.NaN;
  };

  const N = 500;
  const samples: FunctionSample[] = [];
  for (let i = 0; i <= N; i += 1) {
    const x = xMin + (i / N) * span;
    const fx = f(x);
    let d = df(x);
    if (!Number.isFinite(d) && Number.isFinite(fx)) d = dfOneSided(x);
    samples.push({ x, f: Number.isFinite(fx) ? fx : Number.NaN, df: Number.isFinite(d) ? d : Number.NaN });
  }

  const tolerance = Math.max(1e-7, span * 1e-5);
  const finiteF = samples.map((s) => s.f).filter(Number.isFinite).sort((p, q) => p - q);
  const medianAbsF = finiteF.length ? Math.abs(quantile(finiteF, 0.5)) : 0;
  const fScale = Math.max(1, medianAbsF);
  const nearlyConstant = finiteF.length > 0 && Math.max(...finiteF) - Math.min(...finiteF) < 1e-10 * fScale;

  // Roots: sign changes plus even-multiplicity touches found by minimising |f|.
  const rootsRaw: number[] = [];
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    if (Number.isFinite(s.f) && Math.abs(s.f) < 1e-12) rootsRaw.push(s.x);
  }
  for (let i = 1; i < samples.length; i += 1) {
    const left = samples[i - 1];
    const right = samples[i];
    if (!Number.isFinite(left.f) || !Number.isFinite(right.f)) continue;
    if (left.f * right.f < 0) {
      const root = bisect(f, left.x, right.x);
      if (root !== null) rootsRaw.push(root);
    }
  }
  for (let i = 1; i < samples.length - 1; i += 1) {
    const prev = samples[i - 1];
    const cur = samples[i];
    const next = samples[i + 1];
    if (!Number.isFinite(prev.f) || !Number.isFinite(cur.f) || !Number.isFinite(next.f)) continue;
    const absCur = Math.abs(cur.f);
    if (absCur <= Math.abs(prev.f) && absCur <= Math.abs(next.f) && absCur < 1e-2 * fScale) {
      const best = minimiseAbs(f, prev.x, next.x);
      if (Number.isFinite(best.value) && best.value < 1e-6 * fScale) rootsRaw.push(best.x);
    }
  }
  const roots = dedupe(rootsRaw, tolerance);

  // Critical points: zeros of f′, including even-multiplicity touches.
  const criticalRaw: number[] = [];
  if (!nearlyConstant) {
    const finiteDf = samples.map((s) => s.df).filter(Number.isFinite).sort((p, q) => p - q);
    const dfScale = Math.max(1, finiteDf.length ? Math.abs(quantile(finiteDf, 0.5)) : 0);
    for (let i = 0; i < samples.length; i += 1) {
      const s = samples[i];
      if (Number.isFinite(s.df) && Math.abs(s.df) < 1e-11 * dfScale) criticalRaw.push(s.x);
    }
    for (let i = 1; i < samples.length; i += 1) {
      const left = samples[i - 1];
      const right = samples[i];
      if (!Number.isFinite(left.df) || !Number.isFinite(right.df)) continue;
      if (left.df * right.df < 0) {
        const root = bisect(df, left.x, right.x);
        if (root !== null) criticalRaw.push(root);
      }
    }
    for (let i = 1; i < samples.length - 1; i += 1) {
      const prev = samples[i - 1];
      const cur = samples[i];
      const next = samples[i + 1];
      if (!Number.isFinite(prev.df) || !Number.isFinite(cur.df) || !Number.isFinite(next.df)) continue;
      const absCur = Math.abs(cur.df);
      if (absCur <= Math.abs(prev.df) && absCur <= Math.abs(next.df) && absCur < 1e-2 * dfScale) {
        const best = minimiseAbs(df, prev.x, next.x);
        if (Number.isFinite(best.value) && best.value < 1e-6 * dfScale) {
          const value = f(best.x);
          if (Number.isFinite(value)) criticalRaw.push(best.x);
        }
      }
    }
  }
  const criticalPoints = dedupe(criticalRaw, tolerance).filter((x) => Number.isFinite(f(x)));

  const fx = f(x0Used);
  const dfx = df(x0Used);
  const fxFinite = Number.isFinite(fx) ? fx : Number.NaN;
  const dfxFinite = Number.isFinite(dfx) ? dfx : Number.NaN;

  // Definite integral from domainMin to x0 by composite Simpson's rule.
  let integral: number | null;
  if (x0Used <= xMin + 1e-15) {
    integral = 0;
  } else if (nearlyConstant) {
    integral = fxFinite * (x0Used - xMin);
  } else {
    const M = 2000;
    const step = (x0Used - xMin) / M;
    let sum = 0;
    let valid = true;
    for (let i = 0; i <= M; i += 1) {
      const x = xMin + i * step;
      const value = f(x);
      if (!Number.isFinite(value) || Math.abs(value) > 1e7) {
        valid = false;
        break;
      }
      const weight = i === 0 || i === M ? 1 : i % 2 === 1 ? 4 : 2;
      sum += weight * value;
    }
    integral = valid ? (sum * step) / 3 : null;
    if (integral !== null && !Number.isFinite(integral)) integral = null;
  }

  const yValues = samples.map((s) => s.f).filter((v) => Number.isFinite(v) && Math.abs(v) <= 1e7).sort((p, q) => p - q);
  let yLo: number;
  let yHi: number;
  if (yValues.length < 8) {
    yLo = -1;
    yHi = 1;
  } else {
    yLo = quantile(yValues, 0.02);
    yHi = quantile(yValues, 0.98);
    if (yHi - yLo < 1e-9) {
      yLo -= 1;
      yHi += 1;
    }
    const pad = 0.1 * (yHi - yLo);
    yLo -= pad;
    yHi += pad;
  }
  const yDomain: [number, number] = [yLo, yHi];

  // Clip the plotted derivative/tangent to a readable window based on the samples.
  const allPlotValues = samples
    .flatMap((s) => [s.f, s.df])
    .filter((v) => Number.isFinite(v) && Math.abs(v) <= 1e7)
    .sort((p, q) => p - q);
  const graphLimit = Math.max(
    Math.abs(yDomain[0]),
    Math.abs(yDomain[1]),
    allPlotValues.length ? Math.abs(quantile(allPlotValues, 0.97)) * 1.25 : 1,
  );

  const fSeries: SeriesPoint[] = samples
    .filter((s) => Number.isFinite(s.f))
    .map((s) => ({ x: s.x, y: s.f }));
  const dfSeries: SeriesPoint[] = samples
    .filter((s) => Number.isFinite(s.df))
    .map((s) => ({ x: s.x, y: s.df }));
  const series: GraphSpec['series'] = [
    { name: 'f(x)', color: '#22D3EE', data: fSeries },
    { name: 'f′(x)', color: '#8B5CF6', dashed: true, data: dfSeries },
  ];
  if (Number.isFinite(fxFinite) && Number.isFinite(dfxFinite)) {
    const half = 0.12 * span;
    const xa = Math.max(xMin, x0Used - half);
    const xb = Math.min(xMax, x0Used + half);
    series.push({
      name: 'Tangent at x₀',
      color: '#F59E0B',
      data: [
        { x: xa, y: fxFinite + dfxFinite * (xa - x0Used) },
        { x: xb, y: fxFinite + dfxFinite * (xb - x0Used) },
      ],
    });
  }

  const graphs: GraphSpec[] = [
    {
      id: 'function-graph',
      title: `f(x) = ${resolvedExpression}`,
      description:
        'The function, its derivative (dashed) and the tangent line at x₀. Extreme values beyond the readable window are clipped; the canvas shows the function at a zoomed vertical scale.',
      xLabel: 'x',
      yLabel: 'y',
      series,
      referenceX: x0Used,
      referenceLabel: 'x₀',
      yCap: graphLimit,
    },
  ];

  const x0Label = Math.abs(x0Used - requestedX0) > 1e-9 ? ` (clamped from ${requestedX0.toFixed(2)} to stay in the domain)` : '';
  const rootHint =
    roots.length === 0
      ? 'No roots found in the visible domain.'
      : `x ≈ ${roots.slice(0, 4).map((r) => r.toFixed(3)).join(', ')}${roots.length > 4 ? ', …' : ''}`;
  const critHint =
    criticalPoints.length === 0
      ? nearlyConstant
        ? 'A constant function has f′ = 0 everywhere.'
        : 'No stationary points found in the visible domain.'
      : `f′(x) = 0 at x ≈ ${criticalPoints.slice(0, 4).map((r) => r.toFixed(3)).join(', ')}${criticalPoints.length > 4 ? ', …' : ''}`;

  const measurements: Measurement[] = [
    {
      label: 'f(x₀)',
      value: Number.isFinite(fxFinite) ? fxFinite.toFixed(4) : 'Undefined',
      hint: `x₀ = ${x0Used.toFixed(3)}${x0Label}`,
      tone: 'accent',
    },
    {
      label: 'Slope f′(x₀)',
      value: Number.isFinite(dfxFinite) ? dfxFinite.toFixed(4) : 'Undefined',
      hint: 'Central-difference derivative; the tangent line uses this slope.',
      tone: 'violet',
    },
    {
      label: 'Definite integral',
      value: integral === null ? 'Not finite' : integral.toFixed(4),
      unit: integral === null ? '' : 'area',
      hint: integral === null ? 'The interval crosses a point where the function is undefined or unbounded.' : `∫ from x = ${xMin.toFixed(2)} to x₀ = ${x0Used.toFixed(2)} by composite Simpson’s rule.`,
      tone: integral === null ? 'warning' : 'success',
    },
    {
      label: 'Roots in view',
      value: String(roots.length),
      hint: rootHint,
      tone: roots.length > 0 ? 'success' : 'neutral',
    },
    {
      label: 'Critical points',
      value: String(criticalPoints.length),
      hint: critHint,
      tone: criticalPoints.length > 0 ? 'warning' : 'neutral',
    },
    {
      label: 'Family',
      value: FAMILY_LABELS[family],
      hint: 'Use Custom to type a safe expression with x and coefficients a, b, c, d.',
      tone: 'neutral',
    },
  ];

  const summary = `For f(x) = ${resolvedExpression} on [${xMin.toFixed(2)}, ${xMax.toFixed(2)}], f(${x0Used.toFixed(3)}) = ${Number.isFinite(fxFinite) ? fxFinite.toFixed(4) : 'undefined'}${x0Label} and the slope there is ${Number.isFinite(dfxFinite) ? dfxFinite.toFixed(4) : 'undefined'}. The integral from ${xMin.toFixed(2)} to ${x0Used.toFixed(3)} is ${integral === null ? 'not finite on this interval' : integral.toFixed(4)}. The scan finds ${roots.length} root${roots.length === 1 ? '' : 's'} and ${criticalPoints.length} critical point${criticalPoints.length === 1 ? '' : 's'} in the displayed domain.`;

  const data: FunctionData = {
    params: { ...params, family, x0: requestedX0 },
    resolvedExpression,
    samples,
    roots,
    criticalPoints,
    x0Used,
    fx: fxFinite,
    dfx: dfxFinite,
    integral,
    integralFrom: xMin,
    integralTo: x0Used,
    yDomain,
    xDomain: [xMin, xMax],
    familyLabel: FAMILY_LABELS[family],
  };

  return {
    measurements,
    graphs,
    summary,
    valid: true,
    duration: 1,
    data,
    roots,
    criticalPoints,
  };
}

/** External helper used by presets/tests: validate a custom expression safely. */
export function isSafeExpression(expression: string): boolean {
  return validateExpression(expression).valid;
}
