import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  FileJson,
  FileSpreadsheet,
  FlaskConical,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { DIFFICULTY_LABELS, categoryLabel, getSimulation } from '../simulations/registry';
import { SimIcon } from '../components/icons';
import { formatParamValue } from '../lib/validation';
import {
  deleteSavedExperiment,
  duplicateSavedExperiment,
  exportExperimentCsv,
  exportExperimentJson,
  loadSavedExperiments,
  updateSavedExperiment,
  type SavedExperiment,
} from '../lib/storage';
import { cn, formatDateTime, truncate } from '../lib/format';

export default function MyExperiments() {
  const navigate = useNavigate();
  const [items, setItems] = useState<SavedExperiment[]>(() => loadSavedExperiments());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const refresh = () => setItems(loadSavedExperiments());
  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((current) => (current === message ? null : current)), 3200);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const sim = getSimulation(item.simulationId);
      return [item.name, sim?.title ?? '', sim?.tags.join(' ') ?? ''].join(' ').toLowerCase().includes(q);
    });
  }, [items, query]);

  const open = (item: SavedExperiment) => {
    navigate(`/lab/${item.simulationId}`, {
      state: {
        params: item.params,
        difficulty: item.difficulty,
        savedId: item.id,
        name: item.name,
        title: item.name,
        predictionQuestion: item.predictionQuestion,
      },
    });
  };

  const startRename = (item: SavedExperiment) => {
    setEditingId(item.id);
    setDraftName(item.name);
  };

  const commitRename = (item: SavedExperiment) => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== item.name) {
      updateSavedExperiment(item.id, { name: trimmed });
      refresh();
      notify('Experiment renamed.');
    }
    setEditingId(null);
  };

  const duplicate = (item: SavedExperiment) => {
    const copy = duplicateSavedExperiment(item.id);
    refresh();
    if (copy) notify(`Duplicated as “${copy.name}”.`);
  };

  const remove = (item: SavedExperiment) => {
    const okay = window.confirm(`Delete “${item.name}”? This removes the saved configuration from this browser and cannot be undone.`);
    if (!okay) return;
    deleteSavedExperiment(item.id);
    refresh();
    notify('Saved experiment deleted.');
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div>
          <p className="eyebrow">My Experiments</p>
          <h1 className="mt-2 font-display font-semibold tracking-tight text-[color:rgb(var(--ui-ink))] ui-heading">Your saved configurations.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[color:rgb(var(--ui-copy))]">
            Save any laboratory setup, reopen it with every parameter intact, duplicate it for a variant, or export the computed measurements. Everything here is stored in this browser only — there is no account and no server-side database.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/studio" className="btn-primary px-4 py-2.5 text-[13px]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Launch AI Studio
          </Link>
          <Link to="/library" className="btn-secondary px-4 py-2.5 text-[13px]">
            Browse simulations
          </Link>
        </div>
      </div>

      {items.length > 0 ? (
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-[color:rgb(var(--ui-muted))]">
            <span>
              <span className="font-semibold text-[color:rgb(var(--ui-copy))]">{items.length}</span> saved experiment{items.length === 1 ? '' : 's'}
            </span>
            <span className="text-[color:rgb(var(--ui-muted)/0.88)]" aria-hidden="true">
              ·
            </span>
            <span>Most recently updated first</span>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[color:rgb(var(--ui-muted)/0.88)]" aria-hidden="true" />
            <label htmlFor="saved-search" className="sr-only">
              Search saved experiments
            </label>
            <input id="saved-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search saved experiments…" className="field h-9 w-full py-2 pl-9 pr-8 text-[12px] sm:w-64" />
            {query ? (
              <button type="button" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[color:rgb(var(--ui-muted))] hover:text-[color:rgb(var(--ui-ink))]" onClick={() => setQuery('')} aria-label="Clear search">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {items.length === 0 ? (
        <div className="glass mt-8 flex flex-col items-center px-6 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-lg border border-[color:rgb(var(--ui-accent)/0.2)] bg-[color:rgb(var(--ui-accent)/0.07)] text-[color:rgb(var(--ui-accent))]">
            <FlaskConical className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="mt-5 font-display text-2xl font-semibold text-[color:rgb(var(--ui-ink))]">No saved experiments yet</h2>
          <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-[color:rgb(var(--ui-muted))]">
            Open any laboratory, set up the parameters you want to remember, and choose <span className="font-semibold text-[color:rgb(var(--ui-copy))]">Save</span> in the workspace toolbar. The configuration — including its parameters and difficulty — will appear here.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <Link to="/library" className="btn-primary px-4 py-2.5 text-[13px]">
              Choose a simulation
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link to="/demo" className="btn-secondary px-4 py-2.5 text-[13px]">
              Try a guided demo
            </Link>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass mt-6 px-6 py-12 text-center">
          <h2 className="font-display text-xl font-semibold text-[color:rgb(var(--ui-ink))]">No saved experiments match “{query.trim()}”</h2>
          <p className="mt-2 text-[13px] text-[color:rgb(var(--ui-muted))]">Try another name or simulation title.</p>
          <button type="button" className="btn-secondary mt-4 px-4 py-2 text-[12px]" onClick={() => setQuery('')}>
            Clear search
          </button>
        </div>
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => {
            const sim = getSimulation(item.simulationId);
            if (!sim) return null;
            const isEditing = editingId === item.id;
            const visibleParams = sim.parameters
              .filter((spec) => (!spec.visibleWhen || spec.visibleWhen(item.params)) && spec.kind !== 'text')
              .slice(0, 5)
              .map((spec) => {
                const value = item.params[spec.key] ?? sim.defaultParams[spec.key];
                return { key: spec.key, label: spec.label, text: `${formatParamValue(spec, value)}${spec.unit ? ' ' + spec.unit : ''}` };
              });
            return (
              <article key={item.id} className="flex min-w-0 flex-col rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))] p-4 transition-colors hover:border-[color:rgb(var(--ui-line))]">
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-[color:rgb(var(--ui-accent))]">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[color:rgb(var(--ui-accent)/0.1)]">
                      <SimIcon name={sim.icon} className="h-3.5 w-3.5" />
                    </span>
                    {sim.title}
                  </span>
                  <span className="rounded-full border border-[color:rgb(var(--ui-line)/0.9)] bg-[color:rgb(var(--ui-ink)/0.03)] px-2 py-0.5 text-xs font-medium text-[color:rgb(var(--ui-muted))]">{DIFFICULTY_LABELS[item.difficulty]}</span>
                </div>

                {isEditing ? (
                  <form
                    className="mt-3 flex items-center gap-1.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename(item);
                    }}
                  >
                    <label htmlFor={`rename-${item.id}`} className="sr-only">
                      Rename experiment
                    </label>
                    <input
                      id={`rename-${item.id}`}
                      autoFocus
                      type="text"
                      value={draftName}
                      maxLength={80}
                      onChange={(e) => setDraftName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="field h-9 min-w-0 flex-1 py-1.5 text-[13px]"
                    />
                    <button type="submit" className="btn-icon h-8 w-8 border-[color:rgb(var(--ui-success)/0.3)] bg-[color:rgb(var(--ui-success)/0.1)] text-[color:rgb(var(--ui-success))] hover:bg-[color:rgb(var(--ui-success)/0.15)] hover:text-[color:rgb(var(--ui-success))]" aria-label="Save new name" title="Save name" disabled={!draftName.trim()}>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button type="button" className="btn-icon h-8 w-8" onClick={() => setEditingId(null)} aria-label="Cancel rename" title="Cancel">
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </form>
                ) : (
                  <h2 className="mt-3 break-words font-display text-lg font-semibold leading-snug text-[color:rgb(var(--ui-ink))]">{item.name}</h2>
                )}

                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[color:rgb(var(--ui-muted)/0.88)]">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  Updated {formatDateTime(item.updatedAt)}
                </p>

                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  {visibleParams.map((param) => (
                    <span key={param.key} className="inline-flex items-center gap-1.5 rounded-md border border-[color:rgb(var(--ui-line)/0.54)] bg-[color:rgb(var(--ui-ink)/0.025)] px-2 py-1 text-xs text-[color:rgb(var(--ui-muted))]" title={param.label}>
                      <span className="text-[color:rgb(var(--ui-muted)/0.88)]">{param.label}</span>
                      <span className="font-mono text-[color:rgb(var(--ui-copy))]">{param.text}</span>
                    </span>
                  ))}
                  {sim.parameters.length > visibleParams.length ? <span className="px-1 py-1 text-xs text-[color:rgb(var(--ui-muted)/0.88)]">+{sim.parameters.length - visibleParams.length} more</span> : null}
                </div>

                {item.predictionQuestion ? (
                  <p className="mt-3 rounded-lg border border-[color:rgb(var(--ui-accent)/0.15)] bg-[color:rgb(var(--ui-accent)/0.05)] px-2.5 py-2 text-xs leading-snug text-[color:rgb(var(--ui-copy))]">
                    <span className="font-semibold text-[color:rgb(var(--ui-accent))]">Predict:</span> {truncate(item.predictionQuestion, 130)}
                  </p>
                ) : null}

                <div className="mt-auto flex items-center gap-1.5 border-t border-[color:rgb(var(--ui-line)/0.54)] pt-3.5">
                  <button type="button" className="btn-primary min-w-0 flex-1 px-3 py-2 text-[13px]" onClick={() => open(item)}>
                    Open experiment
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button type="button" className="btn-icon h-9 w-9" onClick={() => startRename(item)} aria-label={`Rename ${item.name}`} title="Rename">
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button type="button" className="btn-icon h-9 w-9" onClick={() => duplicate(item)} aria-label={`Duplicate ${item.name}`} title="Duplicate">
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button type="button" className="btn-icon h-9 w-9" onClick={() => { exportExperimentJson(item); notify('JSON export downloaded.'); }} aria-label={`Export ${item.name} as JSON`} title="Export results as JSON">
                    <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button type="button" className="btn-icon h-9 w-9" onClick={() => { exportExperimentCsv(item); notify('CSV export downloaded.'); }} aria-label={`Export ${item.name} as CSV`} title="Export results as CSV">
                    <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button type="button" className="btn-icon h-9 w-9 border-[color:rgb(var(--ui-danger)/0.2)] text-[color:rgb(var(--ui-danger))] hover:border-[color:rgb(var(--ui-danger)/0.4)] hover:bg-[color:rgb(var(--ui-danger)/0.1)] hover:text-[color:rgb(var(--ui-danger))]" onClick={() => remove(item)} aria-label={`Delete ${item.name}`} title="Delete">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {items.length > 0 ? (
        <div className="mt-8 flex flex-wrap items-start gap-2 rounded-xl border border-[color:rgb(var(--ui-line)/0.54)] bg-[color:rgb(var(--ui-ink)/0.02)] px-4 py-3 text-xs leading-relaxed text-[color:rgb(var(--ui-muted))]">
          <FileJson className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[color:rgb(var(--ui-accent))]" aria-hidden="true" />
          <span>
            <span className="font-semibold text-[color:rgb(var(--ui-copy))]">Exports:</span> JSON contains the experiment, parameters, assumptions, formulas, summary and all measurements. CSV contains parameters and measurements in rows for spreadsheets. Both are generated by re-running the deterministic engine on the saved parameters, so they reflect the current engine, not a stale cache.
          </span>
        </div>
      ) : null}

      {toast ? (
        <div className="fixed bottom-5 left-1/2 z-[110] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-lg border border-[color:rgb(var(--ui-success)/0.25)] bg-[color:rgb(var(--ui-panel))] px-4 py-3 text-center text-[13px] text-[color:rgb(var(--ui-copy))]" role="status" aria-live="polite">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
