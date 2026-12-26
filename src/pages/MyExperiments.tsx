import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, BookOpen, Copy, FlaskConical, Search, Trash2 } from 'lucide-react';
import { NotebookDetail } from '../components/NotebookDetail';
import { categoryLabel, getSimulation, simulations } from '../simulations/registry';
import { duplicateNotebook, filterNotebook, notebookRoute, readNotebook, removeNotebook, saveNotebook, type NotebookEntry } from '../lib/notebook';

const subjects = [...new Set(simulations.map((s) => s.category))];

function NotebookIndex() {
  const [data, setData] = useState(() => readNotebook());
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState('');
  const [simulation, setSimulation] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState<'createdAt' | 'updatedAt'>('updatedAt');
  const [notice, setNotice] = useState('');
  const refresh = () => setData(readNotebook());
  useEffect(() => {
    refresh();
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);
  const entries = useMemo(() => filterNotebook(data.entries, { query, subject, simulation, status, sort }), [data.entries, query, subject, simulation, status, sort]);
  const duplicate = (entry: NotebookEntry) => {
    try { saveNotebook(duplicateNotebook(entry)); refresh(); setNotice(`Duplicated ${entry.title}.`); }
    catch { setNotice('The copy could not be saved. Existing records were not changed.'); }
  };
  const remove = (entry: NotebookEntry) => {
    if (!window.confirm(`Delete “${entry.title}” and its saved observations and results? This cannot be undone.`)) return;
    try { removeNotebook(entry.id); refresh(); setNotice(`Deleted ${entry.title}.`); }
    catch { setNotice('Could not delete this experiment.'); }
  };
  return <main className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6 sm:py-12">
    <header className="panel p-6 sm:p-9">
      <p className="eyebrow flex items-center gap-2"><BookOpen size={16} aria-hidden /> Scientific lab notebook</p>
      <h1 className="mt-3 font-display text-4xl font-semibold text-ink sm:text-5xl">My Experiments</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">Resume your investigations, revisit saved engine results, and turn your observations into scientific reports. Records are stored on this device.</p>
      <Link to="/library" className="btn-primary mt-5">Start an experiment <ArrowRight size={16} aria-hidden /></Link>
    </header>
    {data.error && <p className="panel p-4 text-sm text-warning" role="alert">{data.error}</p>}
    {data.skipped > 0 && <p className="panel p-4 text-sm text-warning" role="status">{data.skipped} unreadable, invalid or duplicate record(s) were not opened. Their stored data was not repaired or overwritten.</p>}
    <div className="panel grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5" aria-label="Notebook filters">
      <label className="text-xs text-slate-300"><span className="inline-flex items-center gap-1"><Search size={12} aria-hidden /> Search notebook</span><input className="field mt-1" placeholder="Title, subject, concept…" type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      <label className="text-xs text-slate-300">Subject<select className="field mt-1" value={subject} onChange={(e) => { setSubject(e.target.value); setSimulation(''); }}><option value="">All subjects</option>{subjects.map((s) => <option key={s} value={s}>{categoryLabel(s)}</option>)}</select></label>
      <label className="text-xs text-slate-300">Simulation<select className="field mt-1" value={simulation} onChange={(e) => setSimulation(e.target.value)}><option value="">All simulations</option>{simulations.filter((s) => !subject || subject === s.category).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
      <label className="text-xs text-slate-300">Completion<select className="field mt-1" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any status</option><option value="in-progress">In progress</option><option value="complete">Complete</option></select></label>
      <label className="text-xs text-slate-300">Sort<select className="field mt-1" value={sort} onChange={(e) => setSort(e.target.value === 'createdAt' ? 'createdAt' : 'updatedAt')}><option value="updatedAt">Last modified</option><option value="createdAt">Newest created</option></select></label>
    </div>
    <p className="text-xs text-muted" role="status">{entries.length} {entries.length === 1 ? 'record' : 'records'}{notice ? ` · ${notice}` : ''}</p>
    {entries.length ? <div className="grid gap-4 md:grid-cols-2">{entries.map((entry) => {
      const last = entry.comparisons.at(-1)?.headline ?? entry.runs.at(-1)?.summary;
      return <article key={entry.id} className="panel flex min-w-0 flex-col gap-3 p-5">
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted"><span>{categoryLabel(getSimulation(entry.simulationId)!.category)} · {entry.labels ? 'A/B comparison' : entry.model}</span><span className={entry.progress.completed ? 'text-success' : 'text-accent'}>{entry.progress.completed ? 'Complete' : 'In progress'}</span></div>
        <h2 className="break-words font-display text-xl font-semibold text-ink"><Link className="hover:text-accent" to={`/experiments?record=${entry.id}`}>{entry.title}</Link></h2>
        <p className="line-clamp-2 text-sm text-slate-300">{last || entry.overview}</p>
        <p className="text-xs text-muted">{entry.labels ? `${entry.comparisons.length} recorded pair(s)` : `${entry.runs.length} recorded run(s)`} · Updated {new Date(entry.updatedAt).toLocaleDateString()}</p>
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <Link className="btn-primary" to={`/experiments?record=${entry.id}`}>Open notebook</Link>
          <Link className="btn-secondary" to={notebookRoute(entry)}>{entry.progress.completed ? 'Reopen' : 'Resume'}</Link>
          <button className="btn-icon" type="button" onClick={() => duplicate(entry)} aria-label={`Duplicate ${entry.title}`} title="Duplicate"><Copy size={16} aria-hidden /></button>
          <button className="btn-icon" type="button" onClick={() => remove(entry)} aria-label={`Delete ${entry.title}`} title="Delete"><Trash2 size={16} aria-hidden /></button>
        </div>
      </article>;
    })}</div> : <div className="panel space-y-2 p-8 text-center"><FlaskConical className="mx-auto text-accent" aria-hidden /><h2 className="font-display text-xl text-ink">{data.entries.length ? 'No matching experiments' : 'No readable experiments yet'}</h2><p className="text-sm text-muted">{data.entries.length ? 'Try a different search or clear the filters.' : 'Begin the learning cycle in any lab, or save a comparison to start your notebook.'}</p>{data.entries.length > 0 && <button className="btn-secondary" type="button" onClick={() => { setQuery(''); setSubject(''); setSimulation(''); setStatus(''); }}>Clear filters</button>}</div>}
  </main>;
}

export default function MyExperiments() {
  const [params] = useSearchParams();
  const id = params.get('record');
  if (!id) return <NotebookIndex />;
  const entry = readNotebook().entries.find((e) => e.id === id);
  if (!entry) return <div className="panel mx-auto my-10 max-w-lg p-6" role="alert">This experiment could not be opened. <Link className="text-accent" to="/experiments">Return to the notebook</Link>.</div>;
  return <NotebookDetail key={entry.id} initial={entry} />;
}
