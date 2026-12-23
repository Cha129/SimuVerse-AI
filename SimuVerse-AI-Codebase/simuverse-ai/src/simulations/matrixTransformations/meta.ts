import type { SimulationMeta } from '../types';
import { simulateMatrix } from './engine';

export const matrixMeta: SimulationMeta = {
  id: 'matrix_transformations',
  title: 'Matrix Transformations',
  shortTitle: 'Matrices',
  tagline: 'Edit a matrix. Watch the whole plane respond.',
  description:
    'Edit a live 2×2 matrix and see how it bends the coordinate grid. Explore rotation, reflection, scaling and shear, with determinant, basis vectors and real eigenvectors drawn in place.',
  category: 'mathematics',
  difficulty: 'intermediate',
  tags: ['Linear algebra', 'Eigenvectors', 'Determinant', 'Geometry'],
  icon: 'Grid3X3',
  playbackMode: 'static',
  previewAt: 0.5,
  parameters: [
    {
      key: 'a',
      label: 'a₁₁ · top-left',
      description: 'Entry in row 1, column 1. It is the x-component of the image of e₁ and the x-scale when only a₁₁ is non-zero.',
      kind: 'number',
      min: -3,
      max: 3,
      step: 0.05,
      default: 0.866,
      precision: 2,
    },
    {
      key: 'b',
      label: 'a₁₂ · top-right',
      description: 'Entry in row 1, column 2. It is the x-component of the image of e₂ and produces horizontal shear when non-zero.',
      kind: 'number',
      min: -3,
      max: 3,
      step: 0.05,
      default: -0.5,
      precision: 2,
    },
    {
      key: 'c',
      label: 'a₂₁ · bottom-left',
      description: 'Entry in row 2, column 1. It is the y-component of the image of e₁ and produces vertical shear when non-zero.',
      kind: 'number',
      min: -3,
      max: 3,
      step: 0.05,
      default: 0.5,
      precision: 2,
    },
    {
      key: 'd',
      label: 'a₂₂ · bottom-right',
      description: 'Entry in row 2, column 2. It is the y-component of the image of e₂ and the y-scale when only a₂₂ is non-zero.',
      kind: 'number',
      min: -3,
      max: 3,
      step: 0.05,
      default: 0.866,
      precision: 2,
    },
  ],
  presets: [
    { id: 'rotation', label: 'Rotation 30°', description: 'Area-preserving rotation; det = 1.', values: { a: 0.866, b: -0.5, c: 0.5, d: 0.866 } },
    { id: 'reflection', label: 'Reflection y = x', description: 'Swaps coordinates; det = −1.', values: { a: 0, b: 1, c: 1, d: 0 } },
    { id: 'scale', label: 'Scale 1.5 × 0.5', description: 'Stretches x and compresses y; det = 0.75.', values: { a: 1.5, b: 0, c: 0, d: 0.5 } },
    { id: 'shear', label: 'Shear x', description: 'Slants vertical grid lines while preserving area; det = 1 and trace = 2.', values: { a: 1, b: 1, c: 0, d: 1 } },
    { id: 'singular', label: 'Singular projection', description: 'Collapses the plane onto the x-axis; det = 0.', values: { a: 1, b: 0, c: 0, d: 0 } },
  ],
  defaultParams: { a: 0.866, b: -0.5, c: 0.5, d: 0.866 },
  compare: {
    enabled: true,
    aLabel: 'Configuration A',
    bLabel: 'Configuration B',
    defaultB: { a: 1, b: 1, c: 0, d: 1 },
    note: 'The default pair compares a pure rotation (det = 1, complex eigenvalues) with an area-preserving shear (repeated eigenvalue 1).',
  },
  learning: {
    overview:
      'A 2×2 matrix is a linear transformation of the plane. The columns of M are exactly where the basis vectors e₁ = (1, 0) and e₂ = (0, 1) land, so the whole image of any vector is fixed by those two arrows. The determinant tells you how areas scale: |det M| is the area of the transformed unit square, and a negative determinant flips orientation like a mirror. Eigenvectors are special directions that are not knocked off their line by M; they only get stretched or reversed by the real eigenvalue λ. If the characteristic equation has complex roots, there are no real eigen-directions and the map includes a genuine rotation.',
    objectives: [
      'Read the columns of a matrix as the transformed basis vectors and predict the image of any point.',
      'Classify a 2×2 matrix geometrically using its determinant, trace and eigenvalues.',
      'Use det M to compute area scaling and determine whether orientation is preserved, reversed or collapsed.',
      'Find real eigenvectors from (M − λI)v = 0 and recognise when no real eigenvectors exist.',
    ],
    assumptions: [
      'All transformations are linear maps on ℝ² fixing the origin.',
      'The plotted window shows the reference grid on [−3, 3] × [−3, 3] scaled to fit the changed grid; only the two basis vectors, the unit square and real eigen-directions are highlighted.',
      'Eigenvectors are unit vectors defined up to sign; a scalar matrix has infinitely many and displays one representative.',
      'Matrix entries are real. Complex eigenvalues appear as a conjugate pair and are not drawn as real directions.',
    ],
    formulas: [
      {
        label: 'Matrix–vector product',
        latex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}\\begin{pmatrix} x \\\\ y \\end{pmatrix} = \\begin{pmatrix} ax + by \\\\ cx + dy \\end{pmatrix}',
        note: 'The first column (a, c) is M·e₁ and the second column (b, d) is M·e₂.',
      },
      {
        label: 'Determinant',
        latex: '\\det M = ad - bc',
        note: 'Signed area scale factor of the transformation.',
      },
      {
        label: 'Characteristic equation',
        latex: '\\lambda^2 - (\\operatorname{tr} M)\\lambda + \\det M = 0',
        note: 'Roots are the eigenvalues. Complex roots occur when (tr M)² < 4 det M.',
      },
      {
        label: 'Eigenvector condition',
        latex: 'M\\mathbf{v} = \\lambda\\mathbf{v} \\quad\\Longleftrightarrow\\quad (M - \\lambda I)\\mathbf{v} = \\mathbf{0}',
        note: 'A non-zero solution exists only when det(M − λI) = 0.',
      },
      {
        label: 'Common transformations',
        latex: 'R_\\theta = \\begin{pmatrix}\\cos\\theta & -\\sin\\theta\\\\ \\sin\\theta & \\cos\\theta\\end{pmatrix},\\quad S_x = \\begin{pmatrix}1 & k\\\\ 0 & 1\\end{pmatrix}',
        note: 'Rotation is area-preserving with complex eigenvalues; horizontal shear has repeated eigenvalue 1.',
      },
    ],
    misconceptions: [
      { myth: 'The determinant is the size of the transformed shape.', truth: 'The determinant is the signed factor by which areas are multiplied. A matrix with det = 2 doubles every area, whatever the original shape. In 2D, |det M| is the area of the image of the unit square.' },
      { myth: 'A rotation changes the area of a shape.', truth: 'Every rotation matrix has determinant 1, so areas are preserved. Rotations have complex eigenvalues on the unit circle, so no real direction is merely scaled.' },
      { myth: 'An eigenvector is a vector that does not move at all.', truth: 'An eigenvector’s direction is preserved (or reversed), but its length is multiplied by λ. Only when λ = 1 does the vector stay in the same place.' },
      { myth: 'A negative determinant only means the shape gets smaller.', truth: 'The sign of the determinant tracks orientation. det < 0 reverses orientation, as in a reflection, regardless of |det|.' },
      { myth: 'The rows of the matrix are what you transform basis vectors with.', truth: 'For Mv, the columns are the images of the standard basis vectors: M·e₁ is the first column (a, c) and M·e₂ is the second column (b, d).' },
    ],
    realWorld: [
      'Computer graphics and game engines compose rotation, scale and shear matrices to animate and project objects.',
      'Robotics and mechanics use rotation matrices to convert coordinates between frames and Jacobians to relate joint rates to end-effector motion.',
      'Principal component analysis diagonalises covariance matrices; the eigenvectors are the directions of greatest variance in data.',
      'Image processing applies affine matrices for rotation, shearing and perspective correction; finite-element methods assemble large matrices whose eigenvalues and conditioning govern stability.',
    ],
    challenge:
      'Start from the identity matrix. Change only the top-right entry b from 0 to 2. Predict what happens to the unit square, det M and the eigenvectors. Then set a = 2 and d = 0.5 and compare the eigenvectors with the coordinate axes.',
    predictionQuestion:
      'A matrix has determinant −2. What does it do to areas, and what does it do to orientation? What would you expect the sign of a real eigenvalue to be?',
  },
  compute: (params) =>
    simulateMatrix({
      a: Number(params.a),
      b: Number(params.b),
      c: Number(params.c),
      d: Number(params.d),
    }),
};
