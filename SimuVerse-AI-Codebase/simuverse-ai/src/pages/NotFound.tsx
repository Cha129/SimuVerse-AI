import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center px-4 py-24 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/20 bg-accent/[0.07] text-accent">
        <Compass className="h-6 w-6" aria-hidden="true" />
      </span>
      <p className="eyebrow mt-6">404 · Off the grid</p>
      <h1 className="mt-2 font-display text-4xl font-semibold text-ink">This page is not in the laboratory.</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
        The address may be mistyped or the experiment may have moved. Every implemented simulation lives in the library, and the AI Studio can build a new experiment from a sentence.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2.5">
        <Link to="/" className="btn-primary px-4 py-2.5 text-[12.5px]">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to home
        </Link>
        <Link to="/library" className="btn-secondary px-4 py-2.5 text-[12.5px]">
          Browse simulations
        </Link>
      </div>
    </div>
  );
}
