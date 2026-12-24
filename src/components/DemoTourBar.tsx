import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Presentation, X } from 'lucide-react';
import { DEMOS, getDemo, nextDemoId } from '../lib/demos';
import type { DemoTourId } from '../lib/demoTypes';

/** A slim guided-tour bar shown while a judge walks through the three competition demos. */
export function DemoTourBar() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as { tour?: DemoTourId } | null;
  const tourId = state?.tour;
  const demo = getDemo(tourId);
  if (!demo) return null;
  const nextId = nextDemoId(demo.id);
  const nextDemo = nextId ? getDemo(nextId) : null;

  const goNext = () => {
    if (nextDemo) {
      navigate(nextDemo.to, { state: nextDemo.state });
    } else {
      navigate('/demo?complete=1');
    }
  };

  return (
    <div className="border-b border-[color:rgb(var(--ui-accent)/0.15)] bg-[color:rgb(var(--ui-panel))]">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6 lg:px-8">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:rgb(var(--ui-accent)/0.3)] bg-[color:rgb(var(--ui-accent)/0.1)] px-2.5 py-1 text-xs font-semibold text-[color:rgb(var(--ui-accent))]">
          <Presentation className="h-3 w-3" aria-hidden="true" />
          Guided demo {demo.order} of {DEMOS.length}
        </span>
        <span className="text-[12px] font-medium text-[color:rgb(var(--ui-copy))]">
          {demo.subject}: {demo.title}
        </span>
        <span className="hidden text-xs text-[color:rgb(var(--ui-muted))] md:inline">What to notice: {demo.whatToNotice[0]}</span>
        <div className="ml-auto flex items-center gap-2">
          {nextDemo ? (
            <button type="button" className="btn-primary px-3 py-1.5 text-[13px]" onClick={goNext}>
              Next: {nextDemo.subject}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <button type="button" className="btn-primary px-3 py-1.5 text-[13px]" onClick={goNext}>
              Finish tour
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <Link to="/demo" className="btn-icon h-8 w-8" aria-label="Exit guided demo tour" title="Exit tour">
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
