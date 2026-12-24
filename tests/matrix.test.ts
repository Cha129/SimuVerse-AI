import { describe, expect, it } from 'vitest';
import {
  applyMatrix,
  eigenDecomposition,
  simulateMatrix,
} from '../src/simulations/matrixTransformations/engine';

const rotation90 = { a: 0, b: -1, c: 1, d: 0 };
const reflectionYX = { a: 0, b: 1, c: 1, d: 0 };
const scale = { a: 1.5, b: 0, c: 0, d: 0.5 };
const shear = { a: 1, b: 2, c: 0, d: 1 };

describe('matrix transformation engine', () => {
  it('maps standard basis vectors to the columns of the matrix', () => {
    const e1 = applyMatrix(rotation90, { x: 1, y: 0 });
    const e2 = applyMatrix(rotation90, { x: 0, y: 1 });
    expect(e1.x).toBeCloseTo(0, 12);
    expect(e1.y).toBeCloseTo(1, 12);
    expect(e2.x).toBeCloseTo(-1, 12);
    expect(e2.y).toBeCloseTo(0, 12);
  });

  it('recognises a 90 degree rotation: det 1, trace 0, complex eigenvalues', () => {
    const r = simulateMatrix(rotation90);
    const data = r.data;
    expect(data.determinant).toBeCloseTo(1, 12);
    expect(data.trace).toBeCloseTo(0, 12);
    expect(data.classification).toMatch(/rotation/i);
    expect(data.eigenvalues).toHaveLength(2);
    expect(Math.abs(data.eigenvalues[0].imag)).toBeCloseTo(1, 12);
    expect(data.eigenvalues[0].real).toBeCloseTo(0, 12);
    expect(data.eigenvectors).toHaveLength(0);
    expect(data.rank).toBe(2);
  });

  it('finds real eigenvectors and reverses orientation for a reflection', () => {
    const r = simulateMatrix(reflectionYX);
    expect(r.data.determinant).toBeCloseTo(-1, 12);
    expect(r.data.orientation).toBe('reversed');
    expect(r.data.classification).toMatch(/reflection/i);
    const eigen = eigenDecomposition(reflectionYX);
    expect(eigen.eigenvalues.map((e) => e.real).sort((a, b) => a - b)).toEqual([-1, 1]);
    for (const vector of eigen.eigenvectors) {
      const image = applyMatrix(reflectionYX, { x: vector.x, y: vector.y });
      expect(image.x).toBeCloseTo(vector.eigenvalue * vector.x, 10);
      expect(image.y).toBeCloseTo(vector.eigenvalue * vector.y, 10);
    }
    // Check Mv = λv explicitly for the two known directions (1,1) and (1,-1).
    const diag = eigen.eigenvectors.find((v) => Math.abs(v.eigenvalue - 1) < 1e-9);
    expect(diag).toBeDefined();
    expect(Math.abs(diag!.x)).toBeCloseTo(Math.SQRT1_2, 10);
    expect(Math.abs(diag!.y)).toBeCloseTo(Math.SQRT1_2, 10);
    expect(diag!.x * diag!.y).toBeGreaterThan(0);
  });

  it('handles diagonal scaling and reports the area factor', () => {
    const r = simulateMatrix(scale);
    expect(r.data.determinant).toBeCloseTo(0.75, 12);
    expect(Math.abs(r.data.determinant)).toBeCloseTo(0.75, 12);
    expect(r.measurements.find((m) => m.label === 'Determinant')?.value).toBe('0.750');
    const eigen = eigenDecomposition(scale);
    expect(eigen.eigenvalues.map((e) => e.real).sort((a, b) => a - b)).toEqual([0.5, 1.5]);
    expect(r.data.eigenvectors).toHaveLength(2);
    expect(r.data.orientation).toBe('preserved');
  });

  it('identifies a shear with repeated eigenvalue 1 and determinant 1', () => {
    const r = simulateMatrix(shear);
    expect(r.data.determinant).toBeCloseTo(1, 12);
    expect(r.data.trace).toBeCloseTo(2, 12);
    expect(r.data.classification).toMatch(/shear/i);
    const eigen = eigenDecomposition(shear);
    expect(eigen.repeated).toBe(true);
    expect(eigen.eigenvalues).toHaveLength(1);
    expect(eigen.eigenvalues[0].real).toBeCloseTo(1, 12);
    expect(eigen.eigenvectors).toHaveLength(1);
    expect(Math.abs(eigen.eigenvectors[0].x)).toBeCloseTo(1, 10);
    expect(eigen.eigenvectors[0].y).toBeCloseTo(0, 10);
  });

  it('detects singular projections with zero determinant and collapsed area', () => {
    const r = simulateMatrix({ a: 1, b: 2, c: 0.5, d: 1 });
    expect(r.data.determinant).toBeCloseTo(0, 12);
    expect(r.data.rank).toBe(1);
    expect(r.data.orientation).toBe('collapsed');
    expect(r.data.unitSquare.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
  });

  it('rejects non-finite matrix entries', () => {
    expect(() => simulateMatrix({ a: Number.NaN, b: 0, c: 0, d: 1 })).toThrow();
    expect(() => simulateMatrix({ a: 1, b: Number.POSITIVE_INFINITY, c: 0, d: 1 })).toThrow();
  });
});
