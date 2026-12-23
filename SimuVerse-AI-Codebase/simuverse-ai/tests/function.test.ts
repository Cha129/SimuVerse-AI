import { describe, expect, it } from 'vitest';
import {
  compileExpression,
  evaluateExpression,
  validateExpression,
} from '../src/simulations/functionExplorer/parser';
import { simulateFunction, type FunctionParams } from '../src/simulations/functionExplorer/engine';

describe('safe expression parser', () => {
  it('evaluates arithmetic with the correct precedence', () => {
    expect(evaluateExpression('2*x^2 + 3*x - 1', 2)).toBeCloseTo(13, 12);
    expect(evaluateExpression('2 + 3 * 4', 0)).toBeCloseTo(14, 12);
    expect(evaluateExpression('(2 + 3) * 4', 0)).toBeCloseTo(20, 12);
    expect(evaluateExpression('2^3^2', 0)).toBeCloseTo(512, 12);
    expect(evaluateExpression('-x^2', 3)).toBeCloseTo(-9, 12);
    expect(evaluateExpression('(-x)^2', 3)).toBeCloseTo(9, 12);
    expect(evaluateExpression('2^-3', 0)).toBeCloseTo(0.125, 12);
    expect(evaluateExpression('10 - 4 - 3', 0)).toBeCloseTo(3, 12);
    expect(evaluateExpression('12 / 3 / 2', 0)).toBeCloseTo(2, 12);
  });

  it('supports named constants, coefficients and whitelisted functions', () => {
    expect(evaluateExpression('sin(pi/2)', 0)).toBeCloseTo(1, 12);
    expect(evaluateExpression('cos(0) + ln(e) + log(100) + sqrt(16) + abs(-3)', 0)).toBeCloseTo(1 + 1 + 2 + 4 + 3, 12);
    expect(evaluateExpression('a*exp(b*x) + c', 2, { a: 3, b: 0.5, c: -1 })).toBeCloseTo(3 * Math.exp(1) - 1, 12);
    expect(evaluateExpression('tanh(0) + atan(0) + asin(0)', 0)).toBeCloseTo(0, 12);
  });

  it('returns NaN for undefined real results instead of throwing unsafe values', () => {
    const div = compileExpression('1/x');
    expect(div.evaluate({ x: 0 })).toBeNaN();
    expect(div.evaluate({ x: 2 })).toBeCloseTo(0.5, 12);
    expect(evaluateExpression('sqrt(x)', -4)).toBeNaN();
    expect(evaluateExpression('ln(x)', -1)).toBeNaN();
    expect(evaluateExpression('exp(x)', 1000)).toBeNaN(); // Infinity is normalised to NaN
  });

  it('rejects arbitrary code, unknown identifiers and malformed expressions', () => {
    const rejected = [
      'alert(1)',
      'process.exit(1)',
      'window.location',
      '__proto__',
      'constructor.constructor("return 1")()',
      '2x',
      'x**2',
      'sin(x, 2)',
      'sin()',
      'x +',
      '(x + 1',
      'x + 1)',
      '',
      'x; y',
      'x = 2',
      '`x`',
      '2/0 + x',
    ];
    // The last string is syntactically valid; it should evaluate to NaN rather than be accepted as finite.
    for (const expression of rejected.slice(0, -1)) {
      expect(validateExpression(expression).valid, expression).toBe(false);
    }
    expect(validateExpression('2/0 + x').valid).toBe(true);
    expect(compileExpression('2/0 + x').evaluate({ x: 1 })).toBeNaN();
    expect(validateExpression('x'.repeat(201)).valid).toBe(false);
    expect(validateExpression('('.repeat(40) + 'x' + ')'.repeat(40)).valid).toBe(false);
  });
});

describe('function explorer engine', () => {
  const quad: FunctionParams = {
    family: 'quadratic',
    expression: 'a*x^2 + b*x + c',
    a: 1,
    b: -2,
    c: 0,
    d: 0,
    domainMin: -3,
    domainMax: 5,
    x0: 1,
  };

  it('finds roots, the vertex, the tangent slope and the integral of x^2 - 2x', () => {
    const r = simulateFunction(quad);
    expect(r.roots).toHaveLength(2);
    expect(r.roots[0]).toBeCloseTo(0, 6);
    expect(r.roots[1]).toBeCloseTo(2, 6);
    expect(r.criticalPoints).toHaveLength(1);
    expect(r.criticalPoints[0]).toBeCloseTo(1, 6);
    expect(r.data.fx).toBeCloseTo(-1, 10);
    expect(r.data.dfx).toBeCloseTo(0, 6);
    // ∫_{-3}^{1} (x² - 2x) dx = [x³/3 - x²] = (1/3 - 1) - (-9 - 9) = 52/3
    expect(r.data.integral).toBeCloseTo(52 / 3, 3);
    expect(r.measurements.find((m) => m.label === 'Definite integral')?.value).toBe('17.3333');
    expect(r.data.samples.length).toBe(501);
    expect(r.graphs[0].series[0].data.length).toBeGreaterThan(300);
    expect(r.graphs[0].series.some((s) => s.name === "f′(x)")).toBe(true);
  });

  it('handles a cubic with three roots and two turning points', () => {
    const r = simulateFunction({ ...quad, family: 'cubic', a: 1, b: 0, c: -3, d: 0, domainMin: -3, domainMax: 3, x0: 2 });
    // f = x³ - 3x → roots -√3, 0, √3; critical points at x = ±1
    expect(r.roots).toHaveLength(3);
    expect(r.roots[0]).toBeCloseTo(-Math.sqrt(3), 5);
    expect(r.roots[1]).toBeCloseTo(0, 6);
    expect(r.roots[2]).toBeCloseTo(Math.sqrt(3), 5);
    expect(r.criticalPoints).toHaveLength(2);
    expect(r.criticalPoints[0]).toBeCloseTo(-1, 5);
    expect(r.criticalPoints[1]).toBeCloseTo(1, 5);
    expect(r.data.fx).toBeCloseTo(2, 8);
    expect(r.data.dfx).toBeCloseTo(9, 4);
    // ∫_{-3}^{2} (x³ − 3x) dx = [x⁴/4 − 1.5x²] = (4 − 6) − (20.25 − 13.5) = −8.75
    expect(r.data.integral).toBeCloseTo(-8.75, 5);
  });

  it('evaluates trigonometric and exponential presets with finite output', () => {
    const sine = simulateFunction({ ...quad, family: 'sine', a: 1.5, b: 1, c: 0, d: 0.5, domainMin: -6, domainMax: 6, x0: 1 });
    expect(sine.data.fx).toBeCloseTo(1.5 * Math.sin(1) + 0.5, 10);
    expect(sine.data.dfx).toBeCloseTo(1.5 * Math.cos(1), 6);
    expect(sine.roots.length).toBeGreaterThanOrEqual(3);
    const exp = simulateFunction({ ...quad, family: 'exponential', a: 1, b: 0.5, c: 0, d: 0, domainMin: -4, domainMax: 4, x0: 1 });
    expect(exp.data.fx).toBeCloseTo(Math.exp(0.5), 10);
    expect(exp.data.dfx).toBeCloseTo(0.5 * Math.exp(0.5), 6);
  });

  it('clamps x0 to the domain and reports an undefined integral across a singularity', () => {
    const clamped = simulateFunction({ ...quad, x0: 10 });
    expect(clamped.data.x0Used).toBe(5);
    expect(clamped.summary).toMatch(/clamped/i);
    const singular = simulateFunction({
      ...quad,
      family: 'custom',
      expression: '1/x',
      a: 1,
      b: 0,
      c: 0,
      d: 0,
      domainMin: -1,
      domainMax: 2,
      x0: 1,
    });
    expect(singular.data.integral).toBeNull();
    expect(singular.measurements.find((m) => m.label === 'Definite integral')?.value).toBe('Not finite');
  });

  it('rejects invalid domains and unsafe custom expressions', () => {
    expect(() => simulateFunction({ ...quad, domainMin: 3, domainMax: -3 })).toThrow();
    expect(() => simulateFunction({ ...quad, domainMin: -10, domainMax: 10 })).not.toThrow();
    expect(() => simulateFunction({ ...quad, domainMin: -10, domainMax: 31 })).toThrow();
    expect(() => simulateFunction({ ...quad, family: 'custom', expression: 'alert(1)' })).toThrow();
    expect(() => simulateFunction({ ...quad, family: 'custom', expression: 'x^2 + a', a: 2 })).not.toThrow();
  });
});
