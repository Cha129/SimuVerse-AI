import { describe, expect, it } from 'vitest';
import { createNotebook, captureRun } from '../src/lib/notebook';
import { getSimulation } from '../src/simulations/registry';
import { buildNotebookPdf, linearEquation } from '../src/lib/notebookPdf';

it('generates a paginated A4 PDF from historical results, without recomputing', () => {
  const meta = getSimulation('simple_pendulum')!;
  const entry = createNotebook(meta, meta.defaultParams);
  const run = captureRun(meta, entry.current, meta.compute(entry.current));
  entry.runs.push({ ...run, measurements: [{ label: 'Historical period', value: '12.34567', unit: 's' }] });
  entry.notes = 'Note about uncertainty. '.repeat(320);
  const file = buildNotebookPdf(entry, false);
  const pdf = file.output();
  expect(pdf.startsWith('%PDF-')).toBe(true);
  expect(file.getNumberOfPages()).toBeGreaterThan(1);
  expect(file.internal.pageSize.getWidth()).toBeCloseTo(210, 0);
  expect(pdf).toContain('Historical period');
  expect(pdf).toContain('12.34567');
  expect(pdf).toContain('Angular displacement');
  expect(pdf).toContain(`Page ${file.getNumberOfPages()} of ${file.getNumberOfPages()}`);
});

it('preserves equation grouping without emitting raw TeX commands', () => {
  expect(linearEquation('T_0 = 2\\pi\\sqrt{\\dfrac{L}{g}}')).toBe('T_0 = 2 pi sqrt((L)/(g))');
  expect(linearEquation('\\begin{pmatrix}a & b \\\\ c & d\\end{pmatrix}')).toMatch(/\[a\s*,\s*b\s*;\s*c\s*,\s*d\]/);
});
