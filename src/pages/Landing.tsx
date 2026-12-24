import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  Cpu,
  FlaskConical,
  GitCompareArrows,
  Lightbulb,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';
import { MiniPreview } from '../components/MiniPreview';
import { SimIcon } from '../components/icons';
import { CATEGORIES, countByCategory, getSimulation, simulations } from '../simulations/registry';
import { formatParamValue } from '../lib/validation';
import { generateDemoExperiment } from '../lib/demoAi';
import { cn } from '../lib/format';

const heroParams = { length: 1.8, gravity: 9.81, initialAngle: 32, mass: 1, damping: 0 };

const PROCESS_STEPS = [
  {
    icon: MessageSquare,
    title: 'Describe the experiment',
    body: 'Write a prompt in ordinary language — “show constructive and destructive wave interference” — or upload a textbook diagram in Live AI mode.',
  },
  {
    icon: Workflow,
    title: 'Match & validate',
    body: 'A structured planner selects one implemented simulation and returns parameters. The server checks the simulation id and validates every value against its schema.',
  },
  {
    icon: Cpu,
    title: 'Run the real engine',
    body: 'The mathematical engine integrates the model numerically. Canvas, graphs and measurements all come from the same computed state — never from a pre-rendered animation.',
  },
  {
    icon: BookOpen,
    title: 'Explain, predict, reflect',
    body: 'The Copilot explains only the verified measurements. The learning cycle asks you to predict first, then compare your prediction with what the engine actually returned.',
  },
];

const FEATURES = [
  {
    icon: Cpu,
    title: 'Deterministic mathematical engines',
    body: 'RK4 for the nonlinear pendulum, velocity Verlet with energy-drift checks for orbits, Simpson integration for areas, analytic gradients for optimisation, and real Lloyd iterations for k-means.',
  },
  {
    icon: Sparkles,
    title: 'AI grounded in computed data',
    body: 'Live TokenRouter mode receives the simulation id, model assumptions, current parameters, actual measurements and engine summary. It is instructed not to invent numbers.',
  },
  {
    icon: GitCompareArrows,
    title: 'Side-by-side comparison',
    body: 'Run Earth against the Moon, η = 0.30 against η = 1.20, or two matrices with independent controls, one synchronised clock and a summary built from calculated differences.',
  },
  {
    icon: ShieldCheck,
    title: 'Safe by construction',
    body: 'No generated code is executed. Custom functions pass through a whitelist expression parser, API keys stay server-side, textbook image previews stay in the browser.',
  },
];

const CYCLE = [
  { label: 'Predict', body: 'Commit to an answer before running anything.' },
  { label: 'Experiment', body: 'Change one variable at a time and let the engine run.' },
  { label: 'Observe', body: 'Read live measurements and graphs, not just motion.' },
  { label: 'Explain', body: 'Place your prediction beside the computed result and theory.' },
  { label: 'Reflect', body: 'Take on a transfer challenge and test your new model.' },
];

export default function Landing() {
  const heroMeta = getSimulation('simple_pendulum')!;
  const heroResult = useMemo(() => heroMeta.compute(heroParams), [heroMeta]);
  const counts = useMemo(() => countByCategory(), []);
  const example = useMemo(() => generateDemoExperiment({ prompt: 'Simulate a pendulum on Earth and the Moon.', difficulty: 'beginner' }), []);
  const exampleMeta = getSimulation(example.simulationId);
  const exampleParams = exampleMeta
    ? exampleMeta.parameters.filter((spec) => ['length', 'gravity', 'initialAngle'].includes(spec.key)).map((spec) => `${spec.label}: ${formatParamValue(spec, example.parameters[spec.key])}${spec.unit ? ' ' + spec.unit : ''}`)
    : [];

  return (
    <div>
      {/* Hero */}
      <section className="ui-landing-hero relative overflow-hidden">
        <div className="ui-decorative-wash" aria-hidden="true" />
        <div className="ui-gutter mx-auto grid max-w-[1280px] items-center gap-8 pb-10 pt-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14 lg:pb-14 lg:pt-14">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}>
            <p className="ui-caption inline-flex items-center gap-2 font-medium">
              <span className="h-1.5 w-1.5 rounded-full bg-[color:rgb(var(--ui-accent))]" aria-hidden="true" />
              Intelligent virtual STEM laboratory
            </p>
            <h1 className="ui-hero-heading mt-3 max-w-[16ch] font-display font-semibold text-[color:rgb(var(--ui-ink))]">
              Turn knowledge into <span className="text-gradient">interactive experiences.</span>
            </h1>
            <p className="mt-4 max-w-[50ch] text-[15px] leading-relaxed text-[color:rgb(var(--ui-copy))] sm:text-base">
              SimuVerse AI turns a sentence, a concept or a textbook diagram into a working scientific experiment. Real equations, live visualisation, and an AI Copilot that explains the measurements the engine actually produced.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Link to="/studio" className="btn-primary px-5 py-3 text-[13.5px]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Launch AI Studio
              </Link>
              <Link to="/library" className="btn-secondary px-5 py-3 text-[13.5px]">
                Explore Simulations
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-[color:rgb(var(--ui-muted))]">
              <li className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[color:rgb(var(--ui-success))]" aria-hidden="true" />
                No account required
              </li>
              <li className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[color:rgb(var(--ui-success))]" aria-hidden="true" />
                {simulations.length} working simulations
              </li>
              <li className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[color:rgb(var(--ui-success))]" aria-hidden="true" />
                Works offline in Demo Mode
              </li>
            </ul>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 22, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}>
            <div className="panel relative p-3 sm:p-4">
              <div className="mb-3 flex items-center justify-between gap-3 px-1">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[color:rgb(var(--ui-accent)/0.1)] text-[color:rgb(var(--ui-accent))]">
                    <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[12px] font-semibold leading-tight text-[color:rgb(var(--ui-ink))]">Simple Pendulum · Earth</p>
                    <p className="font-mono text-xs text-[color:rgb(var(--ui-muted)/0.88)]">Working experiment preview</p>
                  </div>
                </div>
                <span className="hidden items-center gap-1.5 rounded-full border border-[color:rgb(var(--ui-success)/0.25)] bg-[color:rgb(var(--ui-success)/0.1)] px-2.5 py-1 text-xs font-semibold text-[color:rgb(var(--ui-success))] sm:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-[color:rgb(var(--ui-success))]" aria-hidden="true" />
                  Engine live
                </span>
              </div>
              <MiniPreview meta={heroMeta} params={heroParams} animate />
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-[color:rgb(var(--ui-line)/0.54)] bg-[color:rgb(var(--ui-ink)/0.025)] px-3 py-2">
                  <p className="text-xs font-semibold text-[color:rgb(var(--ui-muted)/0.88)]">Measured period</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-[color:rgb(var(--ui-ink))]">
                    {heroResult.measurements[0].value}
                    <span className="ml-1 text-xs font-normal text-[color:rgb(var(--ui-muted))]">s</span>
                  </p>
                </div>
                <div className="rounded-xl border border-[color:rgb(var(--ui-line)/0.54)] bg-[color:rgb(var(--ui-ink)/0.025)] px-3 py-2">
                  <p className="text-xs font-semibold text-[color:rgb(var(--ui-muted)/0.88)]">Small-angle T₀</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-[color:rgb(var(--ui-ink))]">
                    {heroResult.measurements[2].value}
                    <span className="ml-1 text-xs font-normal text-[color:rgb(var(--ui-muted))]">s</span>
                  </p>
                </div>
                <div className="col-span-2 flex items-center justify-between gap-2 rounded-xl border border-[color:rgb(var(--ui-line)/0.54)] bg-[color:rgb(var(--ui-ink)/0.025)] px-3 py-2 sm:col-span-1">
                  <div>
                    <p className="text-xs font-semibold text-[color:rgb(var(--ui-muted)/0.88)]">Model</p>
                    <p className="mt-0.5 text-xs font-medium text-[color:rgb(var(--ui-copy))]">Nonlinear RK4</p>
                  </div>
                  <Link to="/lab/simple_pendulum" state={{ params: heroParams, title: 'Pendulum on Earth' }} className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[color:rgb(var(--ui-accent)/0.25)] bg-[color:rgb(var(--ui-accent)/0.1)] text-[color:rgb(var(--ui-accent))] transition-colors hover:bg-[color:rgb(var(--ui-accent)/0.2)]" aria-label="Open this pendulum experiment in the laboratory">
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
            <p className="mt-3 px-2 text-center text-xs text-[color:rgb(var(--ui-muted)/0.88)]">
              This preview is computed and drawn in your browser by the same engine used in the laboratory.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Subject categories */}
      <section className="mx-auto max-w-[1280px] px-4 pb-16 sm:px-6 lg:px-8" aria-labelledby="subjects-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Subject categories</p>
            <h2 id="subjects-title" className="mt-2 font-display text-2xl font-semibold text-[color:rgb(var(--ui-ink))] sm:text-3xl">
              Start with a subject. Only implemented labs are listed as available.
            </h2>
          </div>
          <Link to="/library" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[color:rgb(var(--ui-accent))] hover:text-[color:rgb(var(--ui-accent))]">
            Browse the full library
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {CATEGORIES.map((category) => {
            const count = counts[category.id];
            const available = count > 0;
            return (
              <Link
                key={category.id}
                to={`/library?category=${category.id}`}
                className={cn(
                  'group relative overflow-hidden rounded-lg border p-4 transition-colors duration-200',
                  available
                    ? 'border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))] hover:border-[color:rgb(var(--ui-accent)/0.3)] hover:bg-[color:rgb(var(--ui-panel))]'
                    : 'border-[color:rgb(var(--ui-line)/0.45)] bg-[color:rgb(var(--ui-ink)/0.018)] hover:border-[color:rgb(var(--ui-line)/0.9)]',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className={cn('flex h-9 w-9 items-center justify-center rounded-xl border', available ? 'border-[color:rgb(var(--ui-accent)/0.2)] bg-[color:rgb(var(--ui-accent)/0.1)] text-[color:rgb(var(--ui-accent))]' : 'border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-ink)/0.03)] text-[color:rgb(var(--ui-muted)/0.88)]')}>
                    <SimIcon name={category.icon} className="h-4 w-4" />
                  </span>
                  <span className={cn('rounded-full px-2 py-0.5 font-mono text-xs', available ? 'bg-[color:rgb(var(--ui-success)/0.1)] text-[color:rgb(var(--ui-success))]' : 'bg-[color:rgb(var(--ui-ink)/0.04)] text-[color:rgb(var(--ui-muted)/0.88)]')}>
                    {available ? `${count} available` : 'On the roadmap'}
                  </span>
                </div>
                <h3 className="mt-4 font-display text-[15px] font-semibold text-[color:rgb(var(--ui-ink))]">{category.label}</h3>
                <p className="mt-1 text-[13px] leading-snug text-[color:rgb(var(--ui-muted))]">{category.blurb}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[color:rgb(var(--ui-muted))] group-hover:text-[color:rgb(var(--ui-accent))]">
                  {available ? 'Open category' : 'See what is available'}
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Process */}
      <section className="border-y border-[color:rgb(var(--ui-line)/0.45)] bg-[color:rgb(var(--ui-panel))] py-16 sm:py-20" aria-labelledby="process-title">
        <div className="mx-auto grid max-w-[1280px] gap-10 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-8">
          <div>
            <p className="eyebrow">From prompt to experiment</p>
            <h2 id="process-title" className="mt-2 max-w-[15ch] font-display text-3xl font-semibold leading-tight text-[color:rgb(var(--ui-ink))] sm:text-4xl">
              AI proposes. The engine proves.
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[color:rgb(var(--ui-copy))]">
              SimuVerse AI never lets a language model invent a result or a simulation. The AI’s only job in the Studio is to choose a real laboratory and propose parameters. Everything you see after that is calculated by a deterministic engine.
            </p>
            <div className="mt-6 rounded-lg border border-[color:rgb(var(--ui-accent)/0.15)] bg-[color:rgb(var(--ui-accent)/0.045)] p-4">
              <p className="text-xs font-semibold text-[color:rgb(var(--ui-accent))]">Example request</p>
              <p className="mt-2 text-sm leading-relaxed text-[color:rgb(var(--ui-copy))]">“Simulate a pendulum on Earth and the Moon.”</p>
              <div className="mt-4 flex items-center gap-2 font-mono text-xs text-[color:rgb(var(--ui-muted)/0.88)]">
                <span className="h-px flex-1 bg-[color:rgb(var(--ui-ink)/0.1)]" aria-hidden="true" />
                deterministic mapping
                <span className="h-px flex-1 bg-[color:rgb(var(--ui-ink)/0.1)]" aria-hidden="true" />
              </div>
              {exampleMeta ? (
                <div className="mt-3 rounded-xl border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))] p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-[color:rgb(var(--ui-accent)/0.25)] bg-[color:rgb(var(--ui-accent)/0.1)] px-2 py-0.5 font-mono text-xs text-[color:rgb(var(--ui-accent))]">{exampleMeta.id}</span>
                    <span className="text-[13px] font-semibold text-[color:rgb(var(--ui-ink))]">{example.title}</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {exampleParams.map((param) => (
                      <span key={param} className="rounded-md border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-ink)/0.03)] px-2 py-0.5 font-mono text-xs text-[color:rgb(var(--ui-copy))]">
                        {param}
                      </span>
                    ))}
                  </div>
                  <p className="mt-3 text-[13px] leading-relaxed text-[color:rgb(var(--ui-muted))]">{example.learningObjectives[0]}</p>
                  {example.caveats?.[0] ? (
                    <p className="mt-2 flex gap-1.5 text-xs leading-snug text-[color:rgb(var(--ui-warn)/0.8)]">
                      <Lightbulb className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                      {example.caveats[0]}
                    </p>
                  ) : null}
                </div>
              ) : null}
              <p className="mt-2 text-xs text-[color:rgb(var(--ui-muted)/0.88)]">Shown from the offline deterministic matcher, which is also the Demo Mode used when no API key is configured.</p>
            </div>
          </div>

          <ol className="space-y-3">
            {PROCESS_STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <li key={step.title} className="group flex gap-4 rounded-lg border border-[color:rgb(var(--ui-line)/0.54)] bg-[color:rgb(var(--ui-ink)/0.02)] p-4 transition-colors hover:border-[color:rgb(var(--ui-line))] hover:bg-[color:rgb(var(--ui-ink)/0.035)] sm:p-5">
                  <div className="flex flex-col items-center gap-2">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[color:rgb(var(--ui-accent)/0.2)] bg-[color:rgb(var(--ui-accent)/0.07)] text-[color:rgb(var(--ui-accent))]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-xs text-[color:rgb(var(--ui-muted)/0.88)]">0{index + 1}</span>
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-[color:rgb(var(--ui-ink))]">{step.title}</h3>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[color:rgb(var(--ui-muted))]">{step.body}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Learning cycle */}
      <section className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8" aria-labelledby="cycle-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">A differentiator, not a decoration</p>
            <h2 id="cycle-title" className="mt-2 max-w-[20ch] font-display text-3xl font-semibold leading-tight text-[color:rgb(var(--ui-ink))] sm:text-4xl">
              Every experiment follows a five-stage learning cycle.
            </h2>
          </div>
          <Link to="/lab/simple_pendulum" className="btn-secondary px-4 py-2 text-[13px]">
            Try the cycle on a pendulum
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {CYCLE.map((item, index) => (
            <div key={item.label} className="relative rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))] p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-[color:rgb(var(--ui-accent)/0.8)]">STEP {index + 1}</span>
                {index < CYCLE.length - 1 ? <ArrowRight className="hidden h-3.5 w-3.5 text-[color:rgb(var(--ui-muted)/0.88)] lg:block" aria-hidden="true" /> : null}
              </div>
              <h3 className="mt-3 font-display text-lg font-semibold text-[color:rgb(var(--ui-ink))]">{item.label}</h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[color:rgb(var(--ui-muted))]">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Comparison band */}
      <section className="mx-auto max-w-[1280px] px-4 pb-16 sm:px-6 lg:px-8" aria-labelledby="compare-title">
        <div className="panel overflow-hidden">
          <div className="grid gap-0 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="flex flex-col justify-center p-6 sm:p-8 lg:p-10">
              <p className="eyebrow">Comparison mode</p>
              <h2 id="compare-title" className="mt-2 font-display text-3xl font-semibold leading-tight text-[color:rgb(var(--ui-ink))]">
                One experiment is informative. Two, side by side, are convincing.
              </h2>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-[color:rgb(var(--ui-copy))]">
                Change a single parameter between two synchronised runs and watch the consequences separate in real time. The comparison summary is built from the calculated measurements — it tells you the period ratio, the stability limit, or the WCSS difference, not a vague impression.
              </p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Link to="/compare/simple_pendulum" className="btn-primary px-4 py-2.5 text-[13px]">
                  Earth vs Moon pendulum
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link to="/compare/gradient_descent" className="btn-secondary px-4 py-2.5 text-[13px]">
                  Stable vs overshooting η
                </Link>
              </div>
              <p className="mt-3 text-xs text-[color:rgb(var(--ui-muted)/0.88)]">Every simulation in the registry supports comparison; the default pair highlights its most instructive contrast.</p>
            </div>
            <div className="border-t border-[color:rgb(var(--ui-line)/0.54)] bg-[color:rgb(var(--ui-panel))] p-5 sm:p-6 lg:border-l lg:border-t-0">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:rgb(var(--ui-ink))]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[color:rgb(var(--ui-accent))]" aria-hidden="true" />
                      Earth · g = 9.81 m/s²
                    </span>
                  </div>
                  <MiniPreview meta={heroMeta} params={{ ...heroMeta.defaultParams, gravity: 9.81, initialAngle: 20 }} aspect="square" />
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:rgb(var(--ui-ink))]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[color:rgb(var(--ui-accent))]" aria-hidden="true" />
                      Moon · g = 1.62 m/s²
                    </span>
                  </div>
                  <MiniPreview meta={heroMeta} params={{ ...heroMeta.defaultParams, gravity: 1.62, initialAngle: 20 }} aspect="square" />
                </div>
              </div>
              <div className="mt-4 rounded-xl border border-[color:rgb(var(--ui-line)/0.54)] bg-[color:rgb(var(--ui-ink)/0.025)] px-3.5 py-3 text-[13px] leading-relaxed text-[color:rgb(var(--ui-muted))]">
                <span className="font-semibold text-[color:rgb(var(--ui-copy))]">What the numbers show: </span>
                the same 2 m pendulum released from 20° has a period about √(9.81 / 1.62) ≈ 2.46 times longer on the Moon. The live comparison computes both periods from the nonlinear model and shows the measured ratio.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-[1280px] px-4 pb-16 sm:px-6 lg:px-8" aria-labelledby="features-title">
        <p className="eyebrow">Built like scientific software</p>
        <h2 id="features-title" className="mt-2 max-w-[22ch] font-display text-3xl font-semibold leading-tight text-[color:rgb(var(--ui-ink))]">
          Nothing here is a decorative animation.
        </h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <article key={feature.title} className="rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))] p-5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[color:rgb(var(--ui-line)/0.72)] bg-[color:rgb(var(--ui-ink)/0.03)] text-[color:rgb(var(--ui-accent))]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="mt-4 font-display text-[15px] font-semibold leading-snug text-[color:rgb(var(--ui-ink))]">{feature.title}</h3>
                <p className="mt-2 text-[12px] leading-relaxed text-[color:rgb(var(--ui-muted))]">{feature.body}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-[1280px] px-4 pb-6 sm:px-6 lg:px-8">
        <div className="panel px-5 py-6 sm:px-8 sm:py-8">
          <div className="ui-decorative-wash" aria-hidden="true" />
          <div className="ui-decorative-wash" aria-hidden="true" />
          <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div>
              <p className="eyebrow">Your first experiment is one sentence away</p>
              <h2 className="mt-2 max-w-[22ch] font-display text-3xl font-semibold leading-tight text-[color:rgb(var(--ui-ink))] sm:text-4xl">
                Don’t just learn concepts. Experience them.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[color:rgb(var(--ui-copy))]">
                Open the AI Studio, describe what you want to explore, and land in a laboratory where every slider drives a real model. Or jump straight into the three guided competition demos.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <Link to="/studio" className="btn-primary px-5 py-3 text-[13.5px]">
                Launch AI Studio
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link to="/demo" className="btn-secondary px-5 py-3 text-[13.5px]">
                View competition demos
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}