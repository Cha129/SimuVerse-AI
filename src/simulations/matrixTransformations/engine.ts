import type { GraphSpec, Measurement, SimulationResult } from '../types';

export interface MatrixParams {
  a: number;
  b: number;
  c: number;
  d: number;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface ComplexEigenvalue {
  real: number;
  imag: number;
}

export interface Eigenvector {
  eigenvalue: number;
  /** Unit eigenvector, defined up to sign. */
  x: number;
  y: number;
}

export interface MatrixData {
  params: MatrixParams;
  determinant: number;
  trace: number;
  rank: 0 | 1 | 2;
  eigenvalues: ComplexEigenvalue[];
  eigenvectors: Eigenvector[];
  /** Image of the basis vectors (columns of the matrix). */
  basisImages: { e1: Vec2; e2: Vec2 };
  /** Image of the unit square, counter-clockwise from (0,0). */
  unitSquare: Vec2[];
  classification: string;
  orientation: 'preserved' | 'reversed' | 'collapsed';
}

export interface MatrixResult extends SimulationResult {
  data: MatrixData;
  determinant: number;
  trace: number;
  classification: string;
}

export function applyMatrix(m: MatrixParams, v: Vec2): Vec2 {
  return { x: m.a * v.x + m.b * v.y, y: m.c * v.x + m.d * v.y };
}

function clean(value: number): number {
  return Math.abs(value) < 1e-12 ? 0 : value;
}

function formatNum(value: number, digits = 3): string {
  const v = clean(value);
  if (Math.abs(v) >= 1000 || (Math.abs(v) > 0 && Math.abs(v) < 0.001)) return v.toExponential(2);
  return v.toFixed(digits).replace(/\.?0+$/, '') || '0';
}

/**
 * Eigenvalues and real eigenvectors of a 2×2 real matrix.
 * Characteristic equation: λ² − tr(M)λ + det(M) = 0.
 */
export function eigenDecomposition(m: MatrixParams): {
  eigenvalues: ComplexEigenvalue[];
  eigenvectors: Eigenvector[];
  repeated: boolean;
  scalar: boolean;
  discriminant: number;
} {
  const trace = m.a + m.d;
  const det = m.a * m.d - m.b * m.c;
  const discriminant = trace * trace - 4 * det;
  const scalar = Math.abs(m.b) < 1e-12 && Math.abs(m.c) < 1e-12 && Math.abs(m.a - m.d) < 1e-12;
  if (discriminant < -1e-10) {
    return {
      eigenvalues: [
        { real: trace / 2, imag: Math.sqrt(-discriminant) / 2 },
        { real: trace / 2, imag: -Math.sqrt(-discriminant) / 2 },
      ],
      eigenvectors: [],
      repeated: false,
      scalar,
      discriminant,
    };
  }
  const root = Math.sqrt(Math.max(0, discriminant));
  const lambda1 = (trace + root) / 2;
  const lambda2 = (trace - root) / 2;
  const repeated = root < 1e-9;
  const eigenvalues: ComplexEigenvalue[] = repeated
    ? [{ real: lambda1, imag: 0 }]
    : [
        { real: lambda1, imag: 0 },
        { real: lambda2, imag: 0 },
      ];
  const eigenvectors: Eigenvector[] = [];
  const lambdas = repeated ? [lambda1] : [lambda1, lambda2];
  for (const lambda of lambdas) {
    let x: number;
    let y: number;
    if (scalar) {
      // Every non-zero vector is an eigenvector: show the horizontal one as a representative.
      x = 1;
      y = 0;
    } else {
      // Pick the row of (M − λI) with the larger norm to avoid dividing by a tiny pivot.
      const r1 = Math.hypot(m.a - lambda, m.b);
      const r2 = Math.hypot(m.c, m.d - lambda);
      if (r1 >= r2) {
        x = m.b;
        y = -(m.a - lambda);
      } else {
        x = -(m.d - lambda);
        y = m.c;
      }
      const len = Math.hypot(x, y);
      if (len < 1e-12) {
        // λI-type matrix fallback.
        x = 1;
        y = 0;
      } else {
        x /= len;
        y /= len;
      }
    }
    // Normalise the sign so the rendered direction is deterministic.
    if (x < -1e-12 || (Math.abs(x) <= 1e-12 && y < 0)) {
      x = -x;
      y = -y;
    }
    eigenvectors.push({ eigenvalue: clean(lambda), x: clean(x), y: clean(y) });
  }
  return { eigenvalues, eigenvectors, repeated, scalar, discriminant };
}

export function classifyMatrix(m: MatrixParams, det: number, trace: number, scalar: boolean, complex: boolean): string {
  const eps = 1e-9;
  const allZero = Math.abs(m.a) + Math.abs(m.b) + Math.abs(m.c) + Math.abs(m.d) < eps;
  if (allZero) return 'Zero transformation';
  if (Math.abs(det) < eps) {
    if (Math.abs(m.a - m.d) < eps && Math.abs(m.b + m.c) < eps && trace === 0) return 'Reflection onto a line';
    return 'Singular projection';
  }
  if (scalar) {
    if (Math.abs(m.a - 1) < eps) return 'Identity';
    return m.a > 1 ? 'Uniform scaling (enlargement)' : m.a > 0 ? 'Uniform scaling (contraction)' : 'Uniform scaling with 180° rotation';
  }
  if (complex) {
    const modulus = Math.sqrt(det);
    return Math.abs(modulus - 1) < 1e-3 ? `Rotation (${formatNum((Math.atan2(m.c, m.a) * 180) / Math.PI, 1)}°)` : 'Rotation–scaling';
  }
  if (Math.abs(det - 1) < 1e-3 && Math.abs(trace) < 1e-3) return 'Reflection';
  const disc = trace * trace - 4 * det;
  if (Math.abs(disc) < 1e-9) return 'Shear–scaling';
  if (det > 0) return 'Scaling along two eigen-directions';
  return 'Reflection–scaling';
}

export function simulateMatrix(params: MatrixParams): MatrixResult {
  const m: MatrixParams = {
    a: Number(params.a),
    b: Number(params.b),
    c: Number(params.c),
    d: Number(params.d),
  };
  if (![m.a, m.b, m.c, m.d].every(Number.isFinite)) {
    throw new RangeError('Matrix entries must all be finite numbers.');
  }
  const trace = m.a + m.d;
  const determinant = m.a * m.d - m.b * m.c;
  const rank: 0 | 1 | 2 =
    Math.abs(determinant) > 1e-10 ? 2 : Math.abs(m.a) + Math.abs(m.b) + Math.abs(m.c) + Math.abs(m.d) < 1e-10 ? 0 : 1;
  const eigen = eigenDecomposition(m);
  const complex = eigen.eigenvalues.some((e) => Math.abs(e.imag) > 1e-12);
  const classification = classifyMatrix(m, determinant, trace, eigen.scalar, complex);
  const orientation: MatrixData['orientation'] =
    Math.abs(determinant) < 1e-10 ? 'collapsed' : determinant < 0 ? 'reversed' : 'preserved';
  const basisImages = {
    e1: applyMatrix(m, { x: 1, y: 0 }),
    e2: applyMatrix(m, { x: 0, y: 1 }),
  };
  const unitSquare = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ].map((v) => applyMatrix(m, v));

  const data: MatrixData = {
    params: m,
    determinant,
    trace,
    rank,
    eigenvalues: eigen.eigenvalues,
    eigenvectors: eigen.eigenvectors,
    basisImages,
    unitSquare,
    classification,
    orientation,
  };

  const eigenvalueText = complex
    ? (() => {
        const e = eigen.eigenvalues[0];
        const a = clean(e.real).toFixed(3);
        const b = Math.abs(e.imag).toFixed(3);
        return `${a} ± ${b}i`;
      })()
    : eigen.eigenvalues.map((e, i) => `λ${i + 1} = ${clean(e.real).toFixed(3)}`).join(', ');

  const measurements: Measurement[] = [
    {
      label: 'Determinant',
      value: determinant.toFixed(3),
      hint: 'Area scale factor. Negative values reverse orientation.',
      tone: Math.abs(determinant) < 1e-9 ? 'warning' : determinant < 0 ? 'warning' : 'success',
    },
    {
      label: 'Trace',
      value: trace.toFixed(3),
      hint: 'Sum of the diagonal entries; also the sum of the eigenvalues.',
      tone: 'neutral',
    },
    {
      label: 'Eigenvalues',
      value: eigenvalueText,
      hint: complex ? 'Complex conjugates: the matrix rotates and possibly scales.' : 'Real roots of λ² − tr(M)λ + det(M) = 0.',
      tone: 'violet',
    },
    {
      label: 'Real eigenvectors',
      value: complex ? 'None' : String(eigen.eigenvectors.length),
      hint: eigen.scalar ? 'Scalar matrix: every non-zero vector is an eigenvector.' : complex ? 'No real direction is left unchanged.' : 'Directions satisfying Mv = λv.',
      tone: 'accent',
    },
    {
      label: 'Area scale',
      value: Math.abs(determinant).toFixed(3),
      unit: '×',
      hint: 'Area of the transformed unit square.',
      tone: 'success',
    },
    {
      label: 'Rank',
      value: String(rank),
      hint: rank === 2 ? 'Full rank; the transformation is invertible.' : rank === 1 ? 'Rank 1; the plane collapses onto a line.' : 'Rank 0; every vector maps to the origin.',
      tone: rank === 2 ? 'success' : 'warning',
    },
  ];

  const orientationText =
    orientation === 'preserved' ? 'preserves orientation' : orientation === 'reversed' ? 'reverses orientation' : 'collapses area to zero';
  const summary = `M = [[${formatNum(m.a, 2)}, ${formatNum(m.b, 2)}], [${formatNum(m.c, 2)}, ${formatNum(m.d, 2)}]] is a ${classification.toLowerCase()}. Its determinant is ${determinant.toFixed(3)}, so it scales areas by ${Math.abs(determinant).toFixed(3)}× and ${orientationText}. ${complex ? `The eigenvalues ${eigenvalueText} are complex, so every real direction rotates.` : `The real eigenvalues are ${eigenvalueText}, with ${eigen.eigenvectors.length === 1 ? 'one eigen-direction' : 'two eigen-directions'} shown on the grid.`}`;

  return {
    measurements,
    graphs: [] as GraphSpec[],
    summary,
    valid: true,
    duration: 1,
    data,
    determinant,
    trace,
    classification,
  };
}
