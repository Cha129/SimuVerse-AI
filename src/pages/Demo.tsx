import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Check,
  CircleCheck,
  Cpu,
  FlaskConical,
  Layers,
  Play,
  Presentation,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';
import { MiniPreview } from '../components/MiniPreview';
import { DEMOS } from '../lib/demos';
import { getSimulation } from '../simulations/registry';
import { cn } from '../lib/format';

const ARCHITECTURE = [
  {
    step: '01',
    title: 'Prompt or diagram description',
    body: 'A natural-language request or a typed description of a textbook diagram, with optional subject and difficulty.',
    icon: Sparkles,
  },
  {
    step: '02',
    title: 'Server-side planner',
    body: 'TokenRouter with a structured JSON contract, or the deterministic Demo Mode matcher. The browser never sees the API key.',
    icon: Cpu,
  },
  {
    step: '03',
    title: 'Registry guard + Zod',
    body: 'Only implemented simulation ids survive. Every numeric value is coerced, range-checked and cross-validated; repairs become visible caveats.',
    icon: ShieldCheck,
  },
  {
    step: '04',
    title: 'Deterministic engine',
    body: 'RK4, velocity Verlet, Simpson integration, analytic gradients, real Lloyd iterations and safe expression parsing. No generated code runs.',
    icon: Workflow,
  },
  {
    step: '05',
    title: 'Canvas + charts + data',
    body: 'One computed result feeds the animation, the graphs, the measurement cards, comparison summaries and the learning cycle.',
    icon: Layers,
  },
  {
    step: '06',
    title: 'Grounded Copilot',
    body: 'Live AI or offline guidance explains only those measurements. The offline mode is labelled “Demo Mode” everywhere.',
    icon: BookOpen,
  },
];

export default function Demo() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const complete = searchParams.get('complete') === '1';
  const startTour = () => navigate(DEMOS[0].to, { state: DEMOS[0].state });

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      {complete ? (
        <div className="mb-8 flex flex-col gap-3 rounded-lg border border-[color:rgb(var(--ui-success)/0.25)] bg-[color:rgb(var(--ui-success)/0.07)] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CircleCheck className="mt-0.5 h-5 w-5 shrink-0 text-[color:rgb(var(--ui-success))]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-semibold text-[color:rgb(var(--ui-ink))]">Guided tour complete</h2>
              <p className="mt-0.5 text-[13px] leading-relaxed text-[color:rgb(var(--ui-copy))]">
                You have seen the three pillars: a physics comparison, a live linear-algebra grid, and optimisation behaviour. The same pipeline produced all three.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button type="button" className="btn-secondary px-3 py-2 text-[13px]" onClick={startTour}>
              Run the tour again
            </button>
            <button type="button" className="btn-ghost px-3 py-2 text-[13px]" onClick={() => setSearchParams({}, { replace: true })}>
              Back to overview
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div>
          <p className="eyebrow">Competition demonstration</p>
          <h1 className="mt-2 max-w-[19ch] font-display font-semibold tracking-tight text-[color:rgb(var(--ui-ink))] ui-heading">See the whole idea in three demonstrations.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[color:rgb(var(--ui-copy))]">
            Each demonstration is launchable in one click and runs on the same engines as the full laboratory. Follow the guided tour and a slim bar at the top of every page will lead you to the next act, with a short note on what to notice.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2.5">
          <button type="button" className="btn-primary px-5 py-3 text-[13px]" onClick={startTour}>
            <Presentation className="h-4 w-4" aria-hidden="true" />
            Start guided tour
          </button>
          <Link to="/studio" className="btn-secondary px-5 py-3 text-[13px]">
            Try your own prompt
          </Link>
        </div>
      </div>

      <div className="mt-8 grid gap-5 xl:grid-cols-3">
        {DEMOS.map((demo) => {
          const previewMeta =
            demo.id === 'physics'
              ? getSimulation('simple_pendulum')
              : demo.id === 'mathematics'
                ? getSimulation('matrix_transformations')
                : getSimulation('gradient_descent');
          const previewParams =
            demo.id === 'physics'
              ? demo.state.b
              : demo.id === 'mathematics'
                ? demo.state.params
                : demo.state.b;
          return (
            <article key={demo.id} className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))] transition-colors hover:border-[color:rgb(var(--ui-line))]">
              <div className="p-3 pb-0">
                {previewMeta ? <MiniPreview meta={previewMeta} params={previewParams} aspect="video" /> : null}
              </div>
              <div className="flex flex-1 flex-col p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-[color:rgb(var(--ui-accent)/0.25)] bg-[color:rgb(var(--ui-accent)/0.07)] px-2.5 py-1 text-xs font-semibold text-[color:rgb(var(--ui-accent))]">
                    <FlaskConical className="h-3 w-3" aria-hidden="true" />
                    Demo {demo.order} · {demo.subject}
                  </span>
                  <span className="font-mono text-xs text-[color:rgb(var(--ui-muted)/0.88)]">{previewMeta?.shortTitle ?? ''}</span>
                </div>
                <h2 className="mt-3 font-display text-2xl font-semibold leading-tight text-[color:rgb(var(--ui-ink))]">{demo.title}</h2>
                <p className="mt-1 text-[12px] font-medium text-[color:rgb(var(--ui-accent))]">{demo.subtitle}</p>
                <p className="mt-2.5 text-[13px] leading-relaxed text-[color:rgb(var(--ui-muted))]">{demo.description}</p>

                <div className="mt-4 rounded-xl border border-[color:rgb(var(--ui-line)/0.54)] bg-[color:rgb(var(--ui-ink)/0.022)] p-3">
                  <p className="text-xs font-semibold text-[color:rgb(var(--ui-muted)/0.88)]">What to notice</p>
                  <ul className="mt-2 space-y-1.5">
                    {demo.whatToNotice.slice(0, 2).map((item) => (
                      <li key={item} className="flex gap-2 text-[13px] leading-relaxed text-[color:rgb(var(--ui-copy))]">
                        <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[color:rgb(var(--ui-accent))]" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-auto pt-4">
                  <button type="button" className="btn-primary w-full px-4 py-2.5 text-[13px]" onClick={() => navigate(demo.to, { state: demo.state })}>
                    <Play className="h-4 w-4" aria-hidden="true" />
                    {demo.launchLabel}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Why these demos */}
      <section className="mt-10 grid gap-4 lg:grid-cols-3" aria-label="Why these three demonstrations">
        {[
          {
            title: 'The problem',
            body: 'STEM learners meet equations as static symbols and simulations as black boxes or pretty animations. It is hard to test a prediction, see which quantity changed, or connect a formula to a measurement. SimuVerse AI closes that loop: describe → experiment → measure → explain → reflect.',
          },
          {
            title: 'The AI architecture',
            body: 'The language model is an interface and a planner, never the calculator. A server-side planner proposes; a registry guard and Zod schema dispose; a deterministic engine computes; the Copilot explains the verified output. If the AI or its key is absent, the app falls back to a clearly labelled offline demonstration mode.',
          },
          {
            title: 'The scientific outputs',
            body: 'The pendulum period is measured from numerically integrated zero crossings, not drawn from a timer. The orbit integrator reports its energy drift. The matrix view computes determinant, eigenvalues and eigenvectors live. Gradient descent uses analytic gradients, and k-means runs real Lloyd iterations. Comparison summaries quote those computed differences.',
          },
        ].map((section) => (
          <article key={section.title} className="rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-ink)/0.022)] p-5">
            <h2 className="font-display text-lg font-semibold text-[color:rgb(var(--ui-ink))]">{section.title}</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[color:rgb(var(--ui-muted))]">{section.body}</p>
          </article>
        ))}
      </section>

      {/* Architecture pipeline */}
      <section className="mt-12" aria-labelledby="demo-architecture-title">
        <p className="eyebrow">The AI architecture in one picture</p>
        <h2 id="demo-architecture-title" className="mt-2 max-w-[24ch] font-display text-3xl font-semibold leading-tight text-[color:rgb(var(--ui-ink))]">
          A language model on the edge. Hard mathematics in the middle. Verified numbers at the end.
        </h2>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {ARCHITECTURE.map((item, index) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="relative rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))] p-4">
                <div className="flex items-center justify-between">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[color:rgb(var(--ui-accent)/0.2)] bg-[color:rgb(var(--ui-accent)/0.07)] text-[color:rgb(var(--ui-accent))]">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-xs text-[color:rgb(var(--ui-muted)/0.88)]">{item.step}</span>
                </div>
                <h3 className="mt-3 font-display text-[13.5px] font-semibold leading-snug text-[color:rgb(var(--ui-ink))]">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[color:rgb(var(--ui-muted))]">{item.body}</p>
                {index < ARCHITECTURE.length - 1 ? (
                  <ArrowRight className="absolute -right-[13px] top-1/2 z-10 hidden h-4 w-4 -translate-y-1/2 rounded-full bg-[color:rgb(var(--ui-panel))] text-[color:rgb(var(--ui-accent))] xl:block" aria-hidden="true" />
                ) : null}
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[color:rgb(var(--ui-success)/0.15)] bg-[color:rgb(var(--ui-success)/0.045)] px-4 py-3 text-[13px] text-[color:rgb(var(--ui-copy))]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[color:rgb(var(--ui-success))]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Guardrails shown in the product
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Check className="h-3.5 w-3.5 text-[color:rgb(var(--ui-success))]" aria-hidden="true" />
            Keys stay server-side
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Check className="h-3.5 w-3.5 text-[color:rgb(var(--ui-success))]" aria-hidden="true" />
            No generated code executed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Check className="h-3.5 w-3.5 text-[color:rgb(var(--ui-success))]" aria-hidden="true" />
            Demo Mode is labelled, never disguised
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Check className="h-3.5 w-3.5 text-[color:rgb(var(--ui-success))]" aria-hidden="true" />
            Textbook image previews stay in the browser
          </span>
        </div>
      </section>

      {/* Suggested judge flow */}
      <section className="mt-12 rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] p-6 sm:p-8 bg-[color:rgb(var(--ui-panel))]" aria-labelledby="flow-title">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <p className="eyebrow">Suggested 3-minute flow</p>
            <h2 id="flow-title" className="mt-2 font-display text-2xl font-semibold text-[color:rgb(var(--ui-ink))] sm:text-3xl">
              How to present it to judges
            </h2>
          </div>
          <button type="button" className="btn-primary shrink-0 px-4 py-2.5 text-[13px]" onClick={startTour}>
            Begin with Demo 1
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['0:00', 'Frame the problem', 'Static equations and opaque animations do not let learners test a prediction. SimuVerse AI makes the model inspectable.', '/about'],
            ['0:20', 'Physics comparison', 'Same 2 m pendulum, Earth vs Moon. Point to the synchronised clock and the measured period ratio of about 2.46×.', '/compare/simple_pendulum'],
            ['1:00', 'Mathematics grid', 'Edit a matrix entry. The grid, basis arrows, unit square and determinant change immediately — no AI required.', '/lab/matrix_transformations'],
            ['1:40', 'AI optimisation', 'Compare η = 0.30 with η = 1.20; then push the right side to 2.10 to show divergence. Finish on the architecture diagram above.', '/compare/gradient_descent'],
          ].map(([time, title, body, href], index) => (
            <li key={title} className="rounded-lg border border-[color:rgb(var(--ui-line)/0.54)] bg-black/15 p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[color:rgb(var(--ui-accent))]">{time}</span>
                <span className="font-mono text-xs text-[color:rgb(var(--ui-muted)/0.88)]">0{index + 1}</span>
              </div>
              <h3 className="mt-2.5 font-display text-[15px] font-semibold text-[color:rgb(var(--ui-ink))]">{title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[color:rgb(var(--ui-muted))]">{body}</p>
              <Link to={href} className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[color:rgb(var(--ui-accent))] hover:text-[color:rgb(var(--ui-accent))]">
                Open page
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}