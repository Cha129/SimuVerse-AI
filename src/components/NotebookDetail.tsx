import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Download } from 'lucide-react';
import { MathText } from './MathText';
import { ResultCharts } from './ResultCharts';
import { NotebookComparisonPlot } from './NotebookComparisonPlot';
import { comparisonDetails, comparisonGraphs, nextNotebookChallenge, notebookRoute, restoredGraphs, type NotebookEntry, type NotebookProgress, type NotebookRun } from '../lib/notebook';
import { downloadNotebookData } from '../lib/notebookExport';
import { reflectOnRun, reflectionPrompts, type ReflectionTopic } from '../lib/notebookReflection';
import { useNotebookDraft } from '../lib/useNotebookDraft';

function date(value: string) { return new Date(value).toLocaleString(); }
function format(value: number | null) { return value === null ? '—' : Number(value.toPrecision(5)).toString(); }
const table = 'min-w-full border-collapse text-left text-sm text-slate-300 [&_td]:border-b [&_td]:border-white/5 [&_td]:px-2 [&_td]:py-2 [&_th]:px-2 [&_th]:py-2';

function SavedRun({ run, title }: { run: NotebookRun; title: string }) {
  const graphs = useMemo(() => restoredGraphs(run), [run]);
  return <section className="min-w-0 space-y-3" aria-label={title}>
    <h3 className="font-display font-semibold text-ink">{title}</h3>
    <p className="text-xs text-muted">{date(run.capturedAt)} · Engine-computed snapshot</p>
    <p className="text-sm leading-relaxed text-slate-300">{run.summary}</p>
    {run.issues?.map((issue) => <p key={issue} className="text-sm text-warning">{issue}</p>)}
    {run.measurements.length > 0 && <div className="overflow-x-auto"><table className={table}>
      <caption className="sr-only">Measurements for {title}</caption>
      <thead><tr><th scope="col">Measurement</th><th scope="col">Value</th><th scope="col">Unit</th></tr></thead>
      <tbody>{run.measurements.map((measurement, i) => <tr key={`${measurement.label}-${i}`}><th scope="row" className="font-medium">{measurement.label}</th><td>{measurement.value}</td><td>{measurement.unit ?? '—'}</td></tr>)}</tbody>
    </table></div>}
    <ResultCharts graphs={graphs} compact />
  </section>;
}

export function NotebookDetail({ initial }: { initial: NotebookEntry }) {
  const { entry, schedule, commit, flush, status } = useNotebookDraft(() => initial, true);
  const [text, setText] = useState({ title: initial.title, notes: initial.notes, progress: initial.progress });
  const [selected, setSelected] = useState(initial.comparisons.at(-1)?.id ?? initial.runs.at(-1)?.id ?? '');
  const [scenario, setScenario] = useState<'a' | 'b'>('a');
  const [topic, setTopic] = useState<ReflectionTopic>('summary');
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [reflection, setReflection] = useState('');
  const pair = entry.comparisons.find((p) => p.id === selected);
  const displayed = pair ? pair[scenario] : entry.runs.find((r) => r.id === selected);
  const comparison = pair ? comparisonDetails(entry, pair.a, pair.b) : null;
  const overlays = useMemo(() => pair ? comparisonGraphs(pair.a, pair.b) : [], [pair]);
  const discussion = entry.explanations.filter((r) => r.runId === displayed?.id);
  const labels = (keys: string[]) => keys.map((key) => entry.specs.find((s) => s.key === key)?.label ?? key).join(', ') || 'None';
  const applyText = (draft: NotebookEntry, next = text): NotebookEntry => ({ ...draft, ...next, title: next.title.trim() || draft.title, updatedAt: new Date().toISOString() });
  const edit = (next: typeof text) => { setText(next); schedule((draft) => applyText(draft, next)); };
  const editProgress = (patch: Partial<NotebookProgress>) => edit({ ...text, progress: { ...text.progress, ...patch } });
  const visibleEntry = () => ({ ...entry, ...text, title: text.title.trim() || entry.title });
  const download = async (format: 'pdf' | 'csv' | 'json') => {
    const snapshot = visibleEntry();
    setExporting(true); setFeedback('');
    try {
      if (format === 'pdf') (await import('../lib/notebookPdf')).downloadNotebookPdf(snapshot);
      else downloadNotebookData(snapshot, format);
      setFeedback(`${format.toUpperCase()} report prepared.`);
    } catch { setFeedback('Could not generate the report. Try again or export JSON.'); }
    finally { setExporting(false); }
  };
  const ask = async () => {
    if (!displayed || busy) return;
    setBusy(true); setReflection('');
    try {
      const reply = await reflectOnRun(visibleEntry(), displayed, topic);
      flush();
      const saved = commit((draft) => ({ ...draft, updatedAt: reply.at, explanations: [...draft.explanations, reply] }));
      setReflection(saved ? 'Reflection added below.' : 'Reflection generated, but browser storage did not save it.');
    } catch { setReflection('Reflection unavailable. Try again.'); }
    finally { setBusy(false); }
  };

  return <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 sm:px-6">
    <Link to="/experiments" className="inline-flex items-center gap-2 text-sm text-accent" onClick={() => flush()}><ArrowLeft size={16} aria-hidden /> My Experiments</Link>
    <header className="panel space-y-4 p-5 sm:p-7">
      <p className="eyebrow">Scientific lab notebook / {entry.labels ? 'Comparison' : 'Experiment'}</p>
      <h1 className="break-words font-display text-3xl font-semibold text-ink">{visibleEntry().title}</h1>
      <p className="text-sm text-muted">{entry.model} · {entry.difficulty} · Created {date(entry.createdAt)} · {text.progress.completed ? 'Complete' : 'In progress'}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Link className="btn-primary" to={notebookRoute(entry)} onClick={() => flush()}>{text.progress.completed ? 'Reopen experiment' : 'Resume experiment'}</Link>
        <button className="btn-secondary" type="button" onClick={() => void download('pdf')} disabled={exporting}><Download size={16} aria-hidden /> Download PDF</button>
        <button className="btn-secondary" type="button" onClick={() => void download('json')} disabled={exporting}>JSON</button>
        <button className="btn-secondary" type="button" onClick={() => void download('csv')} disabled={exporting || (!entry.runs.length && !entry.comparisons.length)}>CSV</button>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted"><span role="status">{status} {feedback}</span>
        {status.startsWith('Not saved') ? <button className="btn-secondary" type="button" onClick={() => flush()}>Retry save</button> : null}
      </div>
    </header>
    <section className="panel space-y-4 p-5" aria-labelledby="student-notes">
      <h2 id="student-notes" className="font-display text-lg font-semibold text-ink">Student writing</h2>
      <label className="block text-sm text-slate-300">Experiment title<input className="field mt-1" maxLength={120} value={text.title} onChange={(e) => edit({ ...text, title: e.target.value })} onBlur={() => { if (!text.title.trim()) setText({ ...text, title: entry.title }); }} /></label>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block text-sm text-slate-300">Hypothesis<textarea className="field mt-1 min-h-20" maxLength={1200} readOnly={Boolean(entry.hypothesisRunId)} value={text.progress.prediction} onChange={(e) => editProgress({ prediction: e.target.value })} />{entry.hypothesisRunId && <span className="text-xs text-muted">Locked at the baseline run.</span>}</label>
        <label className="block text-sm text-slate-300">Observations<textarea className="field mt-1 min-h-20" maxLength={2000} value={text.progress.observation} onChange={(e) => editProgress({ observation: e.target.value })} /></label>
        <label className="block text-sm text-slate-300">Notes<textarea className="field mt-1 min-h-20" maxLength={8000} value={text.notes} onChange={(e) => edit({ ...text, notes: e.target.value })} /></label>
        <label className="block text-sm text-slate-300">Conclusion<textarea className="field mt-1 min-h-20" maxLength={4000} value={text.progress.reflection} onChange={(e) => editProgress({ reflection: e.target.value, completed: text.progress.completed && e.target.value.trim().length >= 3 })} /></label>
        <label className="block text-sm text-slate-300">Hypothesis evaluation<select className="field mt-1" value={text.progress.evaluation} onChange={(e) => editProgress({ evaluation: e.target.value as NotebookProgress['evaluation'] })}><option value="">Not evaluated</option><option value="supported">Supported by these results</option><option value="not-supported">Not supported by these results</option><option value="inconclusive">Inconclusive</option></select></label>
        <label className="block text-sm text-slate-300">Challenge outcome<textarea className="field mt-1 min-h-20" maxLength={2000} value={text.progress.challengeOutcome} onChange={(e) => editProgress({ challengeOutcome: e.target.value })} /></label>
      </div>
      <p className="text-sm text-muted"><strong className="text-slate-200">Suggested next challenge:</strong> {nextNotebookChallenge(visibleEntry())}</p>
      {entry.labels && <label className="flex items-start gap-2 text-sm text-slate-300"><input className="mt-1" type="checkbox" disabled={!entry.comparisons.length || text.progress.reflection.trim().length < 3} checked={text.progress.completed} onChange={(e) => editProgress({ completed: e.target.checked, unlocked: e.target.checked ? 4 : text.progress.unlocked })} /> Mark the comparison complete (requires a saved pair and a conclusion)</label>}
    </section>
    <details className="panel space-y-3 p-5"><summary className="cursor-pointer font-display text-lg font-semibold text-ink">Method, theory and assumptions</summary>
      <p className="text-sm text-slate-300">{entry.overview}</p>
      {entry.prompt && <p className="break-words text-sm text-muted">Original prompt: {entry.prompt}</p>}
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted">{entry.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
      {entry.formulas.map((f) => <div className="overflow-x-auto text-sm text-slate-300" key={f.label}><strong>{f.label}</strong><MathText latex={f.latex} display />{f.note}</div>)}
      <p className="font-semibold text-slate-200">Scientific assumptions</p><ul className="list-disc space-y-1 pl-5 text-sm text-muted">{entry.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
      {entry.progress.unlocked >= 3 ? <><p className="font-semibold text-slate-200">Model misconceptions (guidance, not detection)</p>{entry.misconceptions.map((m) => <p key={m.myth} className="text-sm text-muted"><strong>{m.myth}</strong> — {m.truth}</p>)}</> : null}
    </details>
    <details className="panel space-y-3 p-5"><summary className="cursor-pointer font-display text-lg font-semibold text-ink">Parameter history</summary>
      {(entry.labels ? ['a', 'b'] as const : ['a'] as const).map((side) => <div key={side} className="overflow-x-auto"><table className={table}>
        <caption className="mb-2 text-left text-xs text-muted">{entry.labels ? `${side.toUpperCase()} · ${entry.labels[side === 'a' ? 0 : 1]}` : 'Current configuration'}</caption>
        <thead><tr><th>Parameter</th><th>Initial</th><th>Latest</th><th>Unit</th></tr></thead><tbody>{entry.specs.map((s) => <tr key={s.key}><th scope="row" className="font-medium">{s.label}</th><td className="break-all">{(side === 'a' ? entry.initial : entry.initialB)?.[s.key]}</td><td className="break-all">{(side === 'a' ? entry.current : entry.currentB)?.[s.key]}</td><td>{s.unit ?? '—'}</td></tr>)}</tbody>
      </table></div>)}
      <ol className="space-y-2 text-sm text-muted">{entry.configurations.map((c, i) => <li key={i}><details><summary className="cursor-pointer">Configuration {i + 1} · {date(c.at)}</summary><p className="break-words">A: {entry.specs.map((s) => `${s.label} = ${c.a[s.key]} ${s.unit ?? ''}`).join(' · ')}</p>{c.b && <p className="break-words">B: {entry.specs.map((s) => `${s.label} = ${c.b?.[s.key]} ${s.unit ?? ''}`).join(' · ')}</p>}</details></li>)}</ol>
    </details>
    <section className="panel space-y-4 p-5" aria-labelledby="notebook-evidence">
      <h2 className="font-display text-lg font-semibold text-ink" id="notebook-evidence">Historical evidence</h2>
      {!displayed ? <p className="text-sm text-muted">No historical runs were captured. Resume and save an experiment to add evidence. Legacy configurations are preserved without backfilling measurements.</p> : <>
        <label className="block max-w-md text-sm text-slate-300">Recorded run<select className="field mt-1" value={selected} onChange={(e) => setSelected(e.target.value)}>
          {entry.runs.map((r, i) => <option key={r.id} value={r.id}>Trial {i + 1} · {date(r.capturedAt)}{r.id === entry.hypothesisRunId ? ' · Hypothesis baseline' : ''}</option>)}
          {entry.comparisons.map((p, i) => <option key={p.id} value={p.id}>Pair {i + 1} · {date(p.a.capturedAt)}</option>)}
        </select></label>
        {pair && comparison ? <>
          <p className="text-sm font-semibold text-ink">{pair.headline}</p><ul className="list-disc space-y-1 pl-5 text-sm text-muted">{pair.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
          <p className="text-sm text-muted">Varied: {labels(comparison.independent)} · Controlled: {labels(comparison.controlled)}{comparison.independent.length !== 1 ? ' · No isolated independent variable.' : ''}</p>
          <p className="text-xs text-muted">Differences are B minus A, using captured display precision. A dash means the calculation is not applicable.</p>
          <div className="overflow-x-auto"><table className={table}><caption className="sr-only">Computed scenario differences</caption><thead><tr>{['Outcome (unit)', 'A', 'B', 'Difference', 'B/A', 'Change (%)'].map((h) => <th scope="col" key={h}>{h}</th>)}</tr></thead>
            <tbody>{comparison.rows.map((r, i) => <tr key={i}><th scope="row" className="font-medium">{r.label}{r.unit ? ` (${r.unit})` : ''}</th><td>{r.a}</td><td>{r.b ?? '—'}</td><td>{format(r.difference)}</td><td>{format(r.ratio)}</td><td>{format(r.percent)}</td></tr>)}</tbody></table></div>
          {overlays.length > 0 && <div className="grid gap-4 lg:grid-cols-2">{overlays.map((g) => <NotebookComparisonPlot key={g.id} graph={g} />)}</div>}
          <div className="grid gap-5 lg:grid-cols-2"><SavedRun run={pair.a} title={`A · ${entry.labels?.[0] ?? 'A'}`} /><SavedRun run={pair.b} title={`B · ${entry.labels?.[1] ?? 'B'}`} /></div>
        </> : <SavedRun run={displayed} title="Saved measurement results" />}
      </>}
    </section>
    {displayed && <section className="panel space-y-3 p-5" aria-labelledby="record-reflection">
      <h2 id="record-reflection" className="font-display text-lg font-semibold text-ink">Copilot reflection</h2>
      <p className="text-sm text-muted">Uses the selected saved run. In Live AI mode your request and, for writing feedback, the selected excerpt are sent to the configured provider. Suggestions do not edit your writing.</p>
      <div className="flex flex-wrap items-end gap-2">
        {pair && <label className="text-sm text-slate-300">Scenario<select className="field mt-1" value={scenario} onChange={(e) => setScenario(e.target.value === 'b' ? 'b' : 'a')}><option value="a">A · {entry.labels?.[0]}</option><option value="b">B · {entry.labels?.[1]}</option></select></label>}
        <label className="text-sm text-slate-300">Reflection task<select className="field mt-1" value={topic} onChange={(e) => setTopic(e.target.value as ReflectionTopic)}>{Object.entries(reflectionPrompts).map(([key, title]) => <option key={key} value={key}>{title.split('. ')[0]}</option>)}</select></label>
        <button className="btn-secondary" type="button" disabled={busy} onClick={() => void ask()}>{busy ? 'Requesting…' : 'Request reflection'}</button>
      </div>
      <p className="text-xs text-muted" role="status">{reflection}</p>
      {discussion.map((r) => <article className="glass-soft space-y-2 p-4" key={r.id}><p className="eyebrow">{r.mode === 'live' ? 'Live AI interpretation' : 'Offline guidance'}</p><p className="text-sm font-semibold text-ink">{r.question}</p><p className="whitespace-pre-wrap break-words text-sm text-slate-300">{r.answer}</p>{r.uncertainty && <p className="text-xs text-muted">{r.uncertainty}</p>}</article>)}
    </section>}
  </div>;
}
