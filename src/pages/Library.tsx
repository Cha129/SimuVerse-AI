import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Presentation, Search, X } from 'lucide-react';
import { MiniPreview } from '../components/MiniPreview';
import { SimIcon } from '../components/icons';
import {
  ALL_DIFFICULTIES,
  CATEGORIES,
  DIFFICULTY_LABELS,
  simulations,
  type RegisteredSimulation,
} from '../simulations/registry';
import type { CategoryId, Difficulty } from '../simulations/types';
import { cn } from '../lib/format';

const difficultyTone: Record<Difficulty, string> = {
  beginner: 'border-success/25 bg-success/10 text-success',
  intermediate: 'border-accent/25 bg-accent/10 text-accent',
  advanced: 'border-violet/30 bg-violet/10 text-violet',
};

type CategoryFilter = CategoryId | 'all';

function isCategory(value: string | null): value is CategoryId {
  return Boolean(value && CATEGORIES.some((c) => c.id === value));
}

export default function Library() {
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryParam = searchParams.get('category');
  const category: CategoryFilter = isCategory(categoryParam) ? categoryParam : 'all';
  const [query, setQuery] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty | 'all'>('all');

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: simulations.length };
    for (const c of CATEGORIES) map[c.id] = simulations.filter((s) => s.category === c.id).length;
    return map;
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return simulations.filter((sim) => {
      if (category !== 'all' && sim.category !== category) return false;
      if (difficulty !== 'all' && sim.difficulty !== difficulty) return false;
      if (!q) return true;
      const haystack = [sim.title, sim.description, sim.tagline, ...sim.tags, ...sim.learning.objectives].join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }, [category, difficulty, query]);

  const setCategory = (next: CategoryFilter) => {
    if (next === 'all') {
      searchParams.delete('category');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ category: next }, { replace: true });
    }
  };

  const activeCategory = CATEGORIES.find((c) => c.id === category);
  const hasFilters = query.trim().length > 0 || difficulty !== 'all' || category !== 'all';

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div>
          <p className="eyebrow">Simulation library</p>
          <h1 className="mt-2 font-display font-semibold tracking-tight text-[color:rgb(var(--ui-ink))] ui-heading">Choose a laboratory.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[color:rgb(var(--ui-copy))]">
            Every card below is a working, tested experiment. {simulations.length} simulations are available across Physics, Mathematics and Artificial Intelligence. Computer Science and Chemistry are shown as roadmap categories only — no placeholder experiments are labelled as available.
          </p>
        </div>
        <Link to="/demo" className="btn-secondary shrink-0 px-4 py-2.5 text-[13px]">
          <Presentation className="h-4 w-4" aria-hidden="true" />
          Try a guided competition demo
        </Link>
      </div>

      <div className="mt-8 flex flex-col gap-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by subject category">
            <button type="button" className={cn('chip', category === 'all' && 'chip-active')} aria-pressed={category === 'all'} onClick={() => setCategory('all')}>
              All labs
              <span className="font-mono text-xs opacity-70">{counts.all}</span>
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={cn('chip', category === c.id && 'chip-active')}
                aria-pressed={category === c.id}
                onClick={() => setCategory(c.id)}
              >
                <SimIcon name={c.icon} className="h-3.5 w-3.5" />
                {c.label}
                <span className="font-mono text-xs opacity-70">{counts[c.id]}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[color:rgb(var(--ui-muted)/0.88)]" aria-hidden="true" />
              <label htmlFor="library-search" className="sr-only">
                Search simulations
              </label>
              <input
                id="library-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search concepts, titles, tags…"
                className="field h-9 w-full py-2 pl-9 pr-8 text-[12px] sm:w-64"
              />
              {query ? (
                <button type="button" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[color:rgb(var(--ui-muted))] hover:text-[color:rgb(var(--ui-ink))]" onClick={() => setQuery('')} aria-label="Clear search">
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <div>
              <label htmlFor="library-difficulty" className="sr-only">
                Filter by difficulty
              </label>
              <select
                id="library-difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty | 'all')}
                className="field h-9 cursor-pointer py-1.5 text-[12px] sm:w-36"
              >
                <option value="all" className="bg-[color:rgb(var(--ui-panel))]">
                  All difficulties
                </option>
                {ALL_DIFFICULTIES.map((d) => (
                  <option key={d} value={d} className="bg-[color:rgb(var(--ui-panel))]">
                    {DIFFICULTY_LABELS[d]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[color:rgb(var(--ui-muted))]">
          <span aria-live="polite">
            Showing <span className="font-semibold text-[color:rgb(var(--ui-copy))]">{filtered.length}</span> of {simulations.length} implemented simulation{simulations.length === 1 ? '' : 's'}
            {activeCategory ? ` in ${activeCategory.label}` : ''}
            {query.trim() ? ` matching “${query.trim().slice(0, 40)}”` : ''}.
          </span>
          {hasFilters ? (
            <button
              type="button"
              className="text-[13px] font-medium text-[color:rgb(var(--ui-accent))] hover:text-[color:rgb(var(--ui-accent))]"
              onClick={() => {
                setQuery('');
                setDifficulty('all');
                setCategory('all');
              }}
            >
              Clear all filters
            </button>
          ) : null}
        </div>
      </div>

      {filtered.length > 0 ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((sim) => (
            <SimulationCard key={sim.id} sim={sim} />
          ))}
        </div>
      ) : (
        <div className="glass mt-6 flex flex-col items-center px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-lg border border-[color:rgb(var(--ui-line)/0.9)] bg-[color:rgb(var(--ui-ink)/0.03)] text-[color:rgb(var(--ui-muted))]">
            {activeCategory ? <SimIcon name={activeCategory.icon} className="h-5 w-5" /> : <Search className="h-5 w-5" aria-hidden="true" />}
          </span>
          <h2 className="mt-4 font-display text-xl font-semibold text-[color:rgb(var(--ui-ink))]">
            {activeCategory && counts[activeCategory.id] === 0
              ? `No ${activeCategory.label} simulations are available yet`
              : 'No simulations match these filters'}
          </h2>
          <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-[color:rgb(var(--ui-muted))]">
            {activeCategory && counts[activeCategory.id] === 0
              ? `${activeCategory.label} laboratories are on the roadmap. SimuVerse AI does not list unfinished or placeholder experiments as available. The ${simulations.length} live simulations are in Physics, Mathematics and Artificial Intelligence.`
              : 'Try a broader search term, another difficulty, or clear the category filter to see all implemented experiments.'}
          </p>
          <button
            type="button"
            className="btn-secondary mt-5 px-4 py-2 text-[13px]"
            onClick={() => {
              setQuery('');
              setDifficulty('all');
              setCategory('all');
            }}
          >
            Show all simulations
          </button>
        </div>
      )}
    </div>
  );
}

function SimulationCard({ sim }: { sim: RegisteredSimulation }) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))] transition-colors duration-200 hover:border-[color:rgb(var(--ui-line))] hover:bg-[color:rgb(var(--ui-panel))]">
      <div className="relative p-3 pb-0">
        <MiniPreview meta={sim} aspect="video" className="rounded-xl" />
        <span className={cn('absolute right-5 top-5 rounded-full border px-2 py-0.5 text-xs font-semibold', difficultyTone[sim.difficulty])}>
          {DIFFICULTY_LABELS[sim.difficulty]}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4 pt-3.5">
        <div className="flex items-center gap-2 text-xs font-medium">
          <span className="inline-flex items-center gap-1.5 text-[color:rgb(var(--ui-accent))]">
            <SimIcon name={sim.icon} className="h-3.5 w-3.5" />
            {sim.category === 'artificial-intelligence' ? 'Artificial Intelligence' : sim.category === 'mathematics' ? 'Mathematics' : 'Physics'}
          </span>
          <span className="text-[color:rgb(var(--ui-muted)/0.88)]" aria-hidden="true">
            ·
          </span>
          <span className="text-[color:rgb(var(--ui-muted)/0.88)]">{sim.playbackMode === 'static' ? 'Instant response' : sim.playbackMode === 'time' ? 'Real-time animation' : 'Animated run'}</span>
        </div>
        <h2 className="mt-2 font-display text-xl font-semibold text-[color:rgb(var(--ui-ink))]">{sim.title}</h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[color:rgb(var(--ui-muted))]">{sim.description}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {sim.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="rounded-md border border-[color:rgb(var(--ui-line)/0.54)] bg-[color:rgb(var(--ui-ink)/0.025)] px-2 py-0.5 text-xs text-[color:rgb(var(--ui-muted)/0.88)]">
              {tag}
            </span>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-2 border-t border-[color:rgb(var(--ui-line)/0.54)] pt-3.5">
          <Link to={`/lab/${sim.id}`} className="btn-primary flex-1 px-3 py-2 text-[12px]">
            Launch Simulation
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          {sim.compare.enabled ? (
            <Link
              to={`/compare/${sim.id}`}
              className="btn-secondary px-3 py-2 text-[13px]"
              aria-label={`Compare two configurations of ${sim.title}`}
              title="Open comparison mode"
            >
              Compare
            </Link>
          ) : null}
        </div>
      </div>
    </article>
  );
}
