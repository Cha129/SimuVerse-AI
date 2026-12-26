import type { NotebookEntry } from './notebook';

export function notebookFilename(entry: NotebookEntry, extension: string) {
  return `${entry.title.normalize('NFKD').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 60).toLowerCase() || 'simuverse-experiment'}-${entry.createdAt.slice(0, 10)}.${extension}`;
}

export function notebookCsv(entry: NotebookEntry) {
  const rows = [['Run', 'Captured UTC', 'Scenario', 'Kind', 'Name', 'Value', 'Unit']];
  const append = (run: NotebookEntry['runs'][number], scenario: string) => {
    for (const spec of entry.specs) rows.push([run.id, run.capturedAt, scenario, 'parameter', spec.label, String(run.params[spec.key] ?? ''), spec.unit ?? '']);
    for (const m of run.measurements) rows.push([run.id, run.capturedAt, scenario, 'measurement', m.label, m.value, m.unit ?? '']);
  };
  for (const run of entry.runs) append(run, 'Single');
  for (const pair of entry.comparisons) { append(pair.a, `A: ${entry.labels?.[0] ?? ''}`); append(pair.b, `B: ${entry.labels?.[1] ?? ''}`); }
  // Formula-like user labels and expressions must remain inert in spreadsheet apps.
  const cell = (value: string) => `"${(/^[\s]*[=+\-@]/.test(value) && !/^[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value) ? "'" + value : value).replace(/"/g, '""')}"`;
  return rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function downloadNotebookData(entry: NotebookEntry, format: 'json' | 'csv') {
  const output = format === 'json' ? JSON.stringify({ version: 1, experiment: entry }, null, 2) : notebookCsv(entry);
  const url = URL.createObjectURL(new Blob([output], { type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.download = notebookFilename(entry, format);
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
