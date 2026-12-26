import { jsPDF } from 'jspdf';
import { categoryLabel, getSimulation } from '../simulations/registry';
import { comparisonDetails, comparisonGraphs, type NotebookEntry, type NotebookGraph, type NotebookRun } from './notebook';
import { notebookFilename } from './notebookExport';

const glyphs: Record<string, string> = { 'θ': 'theta', 'Θ': 'Theta', 'π': 'pi', 'λ': 'lambda', 'ω': 'omega', 'φ': 'phi', 'μ': 'mu', 'η': 'eta', 'ε': 'epsilon', 'α': 'alpha', 'β': 'beta', 'σ': 'sigma', 'Σ': 'Sum', '∑': 'Sum', '√': 'sqrt', '∫': 'integral', '∞': 'infinity', '≈': '~=', '≠': '!=', '≤': '<=', '≥': '>=', '→': '->', '−': '-', '–': '-', '—': '-', '′': "'", '″': "''", '×': ' x ', '⋅': ' * ', '·': ' * ', 'Δ': 'Delta', '²': '^2', '³': '^3', '₀': '_0', '₁': '_1', '₂': '_2', '’': "'", '‘': "'", '“': '"', '”': '"', '…': '...', '°': ' deg' };
const printable = (s: string) => s.replace(/[^\x20-\x7e\r\n\t]/gu, (c) => glyphs[c] ?? (c.normalize('NFKD').replace(/[^\x20-\x7e]/g, '') || `[U+${c.codePointAt(0)!.toString(16).toUpperCase()}]`));
const axis = (label: string, unit?: string) => unit && !label.includes(unit) ? `${label} (${unit})` : label;
const number = (value: number) => Number(value.toPrecision(5)).toString();
const left = 19, right = 191, width = right - left;
const palette: [number, number, number][] = [[5, 79, 120], [138, 45, 64], [40, 106, 67], [95, 49, 136], [133, 79, 18]];

// Searchable linear notation for the registry's equations; no HTML or raster screenshots.
export function linearEquation(latex: string): string {
  if (latex.length > 1000) return latex;
  const commands: Record<string, string> = {
    approx: ' ~= ', le: ' <= ', ge: ' >= ', in: ' in ', propto: ' proportional to ', to: ' -> ', Longleftrightarrow: ' <=> ',
    cdots: '...', lVert: '||', rVert: '||', sum: 'sum', int: 'integral', pi: ' pi ', theta: 'theta',
    lambda: 'lambda', omega: 'omega', mu: 'mu', phi: 'phi', eta: 'eta', varepsilon: 'epsilon', epsilon: 'epsilon',
    quad: '  ', qquad: '   ', left: '', right: '',
  };
  let i = 0;
  function group(): string {
    if (latex[i] !== '{') return atom();
    i++;
    let content = '';
    while (i < latex.length && latex[i] !== '}') content += atom();
    if (latex[i] === '}') i++;
    return content;
  }
  function atom(): string {
    if (latex[i] === '{') return `(${group()})`;
    const start = latex[i++];
    if (!start) return '';
    if (start === '&') return ', ';
    if (start !== '\\') return start;
    const name = /^[A-Za-z]+/.exec(latex.slice(i))?.[0];
    if (!name) {
      const escaped = latex[i++];
      return escaped === '\\' ? '; ' : escaped === '!' ? '' : ' ';
    }
    i += name.length;
    if (['frac', 'dfrac', 'tfrac'].includes(name)) return `(${group()})/(${group()})`;
    if (['sqrt', 'vec', 'hat', 'dot', 'ddot'].includes(name)) return `${name}(${group()})`;
    if (['text', 'mathbf', 'mathrm', 'operatorname'].includes(name)) return group();
    if (name === 'begin' || name === 'end') {
      const shape = group();
      return shape === 'pmatrix' ? (name === 'begin' ? '[' : ']') : '';
    }
    return Object.hasOwn(commands, name) ? commands[name] : `${name} `;
  }
  let output = '';
  while (i < latex.length) output += atom();
  return output.replace(/\s+/g, ' ').trim();
}

export function buildNotebookPdf(entry: NotebookEntry, compress = true) {
  const pdf = new jsPDF({ format: 'a4', unit: 'mm', compress, putOnlyUsedFonts: true });
  pdf.setProperties({ title: printable(entry.title), author: 'SimuVerse AI', subject: 'Scientific laboratory notebook' });
  let y = 24;
  function header() {
    pdf.setFont('helvetica', 'bold').setFontSize(9).setTextColor(5, 79, 120).text('SIMUVERSE AI  /  SCIENTIFIC LAB NOTEBOOK', left, 14);
    pdf.setDrawColor(169, 188, 198).line(left, 17, right, 17);
    y = 24;
  }
  function space(required: number) { if (y + required > 274) { pdf.addPage(); header(); } }
  function text(value: string, size = 10, bold = false, color: [number, number, number] = [29, 41, 55]) {
    if (!value.trim()) return;
    pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size);
    const lines: string[] = pdf.splitTextToSize(printable(value), width);
    const lead = size * 0.445;
    for (const line of lines) {
      space(lead + 1);
      pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(...color).text(line, left, y);
      y += lead;
    }
    y += 2;
  }
  function heading(title: string) { space(19); y += 3; text(title, 12, true, [5, 79, 120]); }
  function section(title: string, value?: string) { if (value?.trim()) { heading(title); text(value); } }
  function table(headers: string[], rows: string[][], weights: number[]) {
    if (!rows.length) return;
    const widths = weights.map((w) => width * w);
    function cells(values: string[], bold: boolean) {
      pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(8);
      return values.map((value, i) => pdf.splitTextToSize(printable(value), widths[i] - 4) as string[]);
    }
    function draw(lines: string[][], offset: number, count: number, band: boolean, bold: boolean) {
      const height = count * 4 + 2;
      const fill = bold ? [224, 234, 241] : band ? [245, 247, 249] : [255, 255, 255];
      pdf.setFillColor(fill[0], fill[1], fill[2]);
      pdf.rect(left, y - 3, width, height, 'F');
      pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(8).setTextColor(25, 40, 53);
      let x = left;
      lines.forEach((cell, i) => { cell.slice(offset, offset + count).forEach((line, index) => pdf.text(line, x + 2, y + index * 4)); x += widths[i]; });
      y += height;
    }
    const headerLines = cells(headers, true);
    const headerCount = Math.max(...headerLines.map((x) => x.length));
    space(headerCount * 4 + 10); draw(headerLines, 0, headerCount, false, true);
    rows.forEach((row, i) => {
      const lines = cells(row, false);
      const count = Math.max(1, ...lines.map((x) => x.length));
      let offset = 0;
      while (offset < count) {
        if (y + Math.min(10, (count - offset) * 4 + 2) > 274) { pdf.addPage(); header(); draw(headerLines, 0, headerCount, false, true); }
        const fits = Math.max(1, Math.floor((274 - y - 2) / 4));
        const chunk = Math.min(fits, count - offset);
        draw(lines, offset, chunk, i % 2 === 0, false);
        offset += chunk;
        if (offset < count) { pdf.addPage(); header(); draw(headerLines, 0, headerCount, false, true); }
      }
    });
    y += 4;
  }
  function plot(graph: NotebookGraph) {
    const values = graph.series.flatMap((s) => s.points).filter((p): p is [number, number] => p[1] !== null && (graph.yCap === undefined || Math.abs(p[1]) <= graph.yCap));
    if (!values.length) { section(graph.title, 'No plottable samples were captured.'); return; }
    const xs = values.map(([x]) => x), ys = values.map(([, v]) => v);
    const minX = Math.min(...xs), minY = Math.min(...ys), maxX = Math.max(...xs), maxY = Math.max(...ys);
    const titleLines = pdf.setFont('helvetica', 'bold').setFontSize(10).splitTextToSize(printable(graph.title), width).length;
    space(74 + titleLines * 4.5);
    text(graph.title, 10, true);
    space(70);
    const x0 = left + 24, x1 = right - 6, y0 = y + 7, y1 = y + 52;
    const coordinate = (v: number, lo: number, hi: number) => hi === lo ? 0.5 : (v - lo) / (hi - lo);
    const xCoord = (x: number) => x0 + coordinate(x, minX, maxX) * (x1 - x0);
    const yCoord = (v: number) => y1 - coordinate(v, minY, maxY) * (y1 - y0);
    pdf.setFont('helvetica', 'normal').setFontSize(7).setTextColor(65, 80, 94).setLineWidth(0.18);
    for (let i = 0; i <= 4; i++) {
      const x = x0 + (x1 - x0) * i / 4, cy = y1 - (y1 - y0) * i / 4;
      pdf.setDrawColor(219, 227, 232).line(x, y0, x, y1).line(x0, cy, x1, cy);
      if (minX !== maxX || i === 2) pdf.text(number(minX + (maxX - minX) * i / 4), x, y1 + 4, { align: 'center' });
      if (minY !== maxY || i === 2) pdf.text(number(minY + (maxY - minY) * i / 4), x0 - 2, cy + 1, { align: 'right' });
    }
    pdf.text(printable(axis(graph.yLabel, graph.yUnit)), x0, y + 3);
    pdf.text(printable(axis(graph.xLabel, graph.xUnit)), (x0 + x1) / 2, y1 + 9, { align: 'center' });
    graph.series.forEach((series, i) => {
      pdf.setDrawColor(...palette[i % palette.length]).setLineWidth(0.48);
      pdf.setLineDashPattern((series.dashed ?? Boolean(i % 2)) ? [1.5, 1] : [], 0);
      let prev: [number, number] | undefined;
      for (const [x, value] of series.points) {
        if (value === null || (graph.yCap !== undefined && Math.abs(value) > graph.yCap)) { prev = undefined; continue; }
        const p: [number, number] = [xCoord(x), yCoord(value)];
        if (prev) pdf.line(...prev, ...p);
        else pdf.circle(...p, 0.43);
        prev = p;
      }
    });
    pdf.setLineDashPattern([], 0);
    y = y1 + 15;
    graph.series.forEach((series, index) => text(`${(series.dashed ?? Boolean(index % 2)) ? 'Dashed' : 'Solid'}: ${series.name}`, 8, false, palette[index % palette.length]));
    if (graph.description) text(graph.description, 8);
    if (graph.yCap !== undefined) text(`Plot omits values outside +/-${graph.yCap}; measurement values are unchanged.`, 8);
  }
  const parameterRows = (initial: NotebookEntry['initial'], current: NotebookEntry['current']) => entry.specs.map((p) => [p.label, String(initial[p.key] ?? '-'), String(current[p.key] ?? '-'), p.unit ?? '-']);
  function renderRun(run: NotebookRun, label: string) {
    heading(`Engine-computed results: ${label}`);
    text(`${run.capturedAt}  |  Run ${run.id}${run.id === entry.hypothesisRunId ? '  |  Locked hypothesis baseline' : ''}`, 8);
    text(run.summary);
    run.issues?.forEach((issue) => text(issue));
    table(['Measurement', 'Value', 'Unit'], run.measurements.map((m) => [m.label, m.value, m.unit ?? '-']), [0.46, 0.38, 0.16]);
    table(['Parameter', 'At capture', 'Unit'], entry.specs.map((p) => [p.label, String(run.params[p.key] ?? '-'), p.unit ?? '-']), [0.46, 0.38, 0.16]);
    run.graphs.forEach(plot);
  }
  header();
  text(entry.title, 23, true);
  text(`${categoryLabel(getSimulation(entry.simulationId)!.category)}  |  ${entry.model}  |  ${entry.difficulty}`);
  text(`Created ${entry.createdAt.slice(0, 10)}; last modified ${entry.updatedAt.slice(0, 10)} (UTC)  |  ${entry.progress.completed ? 'Complete' : 'In progress'}`, 9);
  section('Overview', entry.overview);
  section('Original prompt', entry.prompt);
  section('Learning objectives', entry.objectives.map((s) => `- ${s}`).join('\n'));
  section('Student hypothesis', entry.progress.prediction || 'Not recorded.');
  if (entry.formulas.length) {
    heading('Scientific theory and governing equations');
    entry.formulas.forEach((formula) => { text(formula.label, 10, true); text(linearEquation(formula.latex)); if (formula.note) text(formula.note, 9); });
  }
  section('Methodology', `${entry.labels ? 'Two independent configurations of the same model were compared.' : 'A deterministic model was evaluated with the recorded configuration.'} Measurements and plots below come from saved runs, not recreated or AI-generated data. Plots use sampled engine data and may omit intermediate points.`);
  heading(entry.labels ? `Parameters: A / ${entry.labels[0]}` : 'Experimental parameters');
  table(['Parameter', 'Initial', 'Latest', 'Unit'], parameterRows(entry.initial, entry.current), [0.35, 0.25, 0.25, 0.15]);
  if (entry.labels && entry.initialB && entry.currentB) {
    heading(`Parameters: B / ${entry.labels[1]}`);
    table(['Parameter', 'Initial', 'Latest', 'Unit'], parameterRows(entry.initialB, entry.currentB), [0.35, 0.25, 0.25, 0.15]);
  }
  if (!entry.runs.length && !entry.comparisons.length) section('Engine-computed results', 'No historical measurements were captured. Resume the experiment and capture a run to add evidence.');
  entry.runs.forEach((run, i) => renderRun(run, `Trial ${i + 1}`));
  entry.comparisons.forEach((pair, i) => {
    const details = comparisonDetails(entry, pair.a, pair.b);
    const names = (keys: string[]) => keys.map((key) => entry.specs.find((p) => p.key === key)?.label ?? key).join(', ') || 'None';
    heading(`Comparative analysis: Pair ${i + 1}`);
    text(pair.headline); pair.bullets.forEach((s) => text(`- ${s}`));
    text(`Varied (independent candidates): ${names(details.independent)}. Held fixed (controlled): ${names(details.controlled)}. Dependent candidates: the measured outcomes below.`);
    if (details.independent.length !== 1) text('This pair does not isolate a single changed variable; do not attribute an effect to one parameter alone.');
    text('Difference is B minus A. Ratios and percentages are omitted where the baseline or measurement scale does not support them. Derived values use displayed measurement precision.', 8);
    table(['Measurement (unit)', 'A', 'B', 'B - A', 'B / A', 'Change %'], details.rows.map((r) => [axis(r.label, r.unit), r.a, r.b ?? '-', ...[r.difference, r.ratio, r.percent].map((v) => v === null ? '-' : number(v))]), [0.34, 0.14, 0.14, 0.13, 0.11, 0.14]);
    comparisonGraphs(pair.a, pair.b).forEach(plot);
    renderRun(pair.a, `Pair ${i + 1} / A: ${entry.labels?.[0] ?? 'A'}`);
    renderRun(pair.b, `Pair ${i + 1} / B: ${entry.labels?.[1] ?? 'B'}`);
  });
  section('Student hypothesis evaluation', entry.progress.evaluation ? `${entry.progress.evaluation}${entry.evaluationRunId ? `\nSource run: ${entry.evaluationRunId}` : ''}` : undefined);
  section('Student observations', entry.progress.observation ? `${entry.progress.observation}${entry.observationRunId ? `\nSource run: ${entry.observationRunId}` : ''}` : undefined);
  section('Student notes', entry.notes);
  if (entry.progress.unlocked >= 3 && entry.misconceptions.length) section('Model misconception guidance (not a diagnosis)', entry.misconceptions.map((m) => `Misconception: ${m.myth}\nCorrection: ${m.truth}`).join('\n'));
  if (entry.progress.unlocked >= 4 || entry.progress.challengeOutcome) section('Follow-up challenge', `${entry.assignedChallenge ?? entry.challenge}\nOutcome: ${entry.progress.challengeOutcome || 'Not recorded.'}`);
  section('Student conclusion', entry.progress.reflection || 'Not recorded.');
  for (const reply of entry.explanations) section(`${reply.mode === 'live' ? 'Live AI' : 'Offline guidance'}: ${reply.question}`, `Source run: ${reply.runId}\n${reply.answer}${reply.uncertainty ? `\nCaveat: ${reply.uncertainty}` : ''}`);
  section('Scientific assumptions and limitations', entry.assumptions.map((s) => `- ${s}`).join('\n'));
  const total = pdf.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    pdf.setPage(i).setDrawColor(169, 188, 198).setLineWidth(0.2).line(left, 282, right, 282);
    pdf.setTextColor(65, 80, 94).setFont('helvetica', 'normal').setFontSize(8).text(`Page ${i} of ${total}`, right, 287, { align: 'right' });
  }
  return pdf;
}

export function downloadNotebookPdf(entry: NotebookEntry) {
  buildNotebookPdf(entry).save(notebookFilename(entry, 'pdf'));
}
