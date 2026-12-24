import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Check,
  CircleAlert,
  Cpu,
  FlaskConical,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';
import { ModeBadge } from '../components/ModeBadge';
import { MathText } from '../components/MathText';
import { simulations } from '../simulations/registry';

const MODELS = [
  {
    id: 'simple_pendulum',
    model: 'Nonlinear pendulum',
    equation: '\\ddot{\\theta} = -\\tfrac{g}{L}\\sin\\theta - b\\dot{\\theta}',
    method: 'Classical RK4, 240 steps per nominal second; elliptic period via AGM; period measured from upward zero crossings.',
  },
  {
    id: 'wave_interference',
    model: 'Two travelling waves + superposition',
    equation: 'y = A_1\\cos(k_1x-\\omega_1t) + A_2\\cos(k_2x-\\omega_2t+\\phi)',
    method: 'Analytic evaluation on a 260-point spatial grid; phasor resultant amplitude when frequencies match; beats when they differ.',
  },
  {
    id: 'orbital_mechanics',
    model: 'Two-body gravity, tangential launch',
    equation: '\\vec{a} = -\\tfrac{\\mu}{r^3}\\vec{r}',
    method: 'Symplectic velocity Verlet, 3600 steps over three circular periods; eccentricity, energy and Kepler period from closed-form elements; relative energy drift shown.',
  },
  {
    id: 'matrix_transformations',
    model: 'Real 2×2 linear map',
    equation: 'M\\mathbf{v} = \\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}\\binom{x}{y}',
    method: 'Direct algebra; eigenvalues from the characteristic quadratic; eigenvectors normalised from (M − λI)v = 0; complex pairs reported without real directions.',
  },
  {
    id: 'function_explorer',
    model: 'Safe-parsed real function',
    equation: "f'(x) \\approx \\tfrac{f(x+h)-f(x-h)}{2h}",
    method: 'Whitelist expression parser (no eval); central difference h = 10⁻⁵·max(1,|x|); composite Simpson with 2000 subintervals; roots and stationary points scanned on 500 intervals and refined by bisection / golden section.',
  },
  {
    id: 'gradient_descent',
    model: '1D gradient descent',
    equation: 'x_{k+1} = x_k - \\eta f\'(x_k)',
    method: 'Analytic gradients for a quadratic bowl and a double well; convergence at |f′| < 10⁻⁴; divergence at |x| > 12 or |f| > 10⁸; no noise or momentum.',
  },
  {
    id: 'kmeans_clustering',
    model: 'Lloyd’s k-means',
    equation: '\\mathrm{WCSS} = \\sum_{j=1}^{k}\\sum_{x_i\\in C_j}\\lVert x_i-\\mu_j\\rVert^2',
    method: 'Seeded deterministic datasets; k-means++ or uniform-random seeding; real assignment and mean-update frames; stops only when no label changes or the iteration limit is reached.',
  },
];

const TESTS = [
  'Pendulum small-angle and elliptic periods, energy conservation, damping, Moon/Earth scaling, invalid inputs.',
  'Wave relation λ = v/f, phasor amplitude at 0°/90°/180°, sample-by-sample superposition, beating, destructive partial cancellation.',
  'Matrix basis images, determinants, eigenvalues/eigenvectors for rotation, reflection, scaling, shear and singular maps.',
  'Safe parser precedence and associativity, function whitelist, rejection of arbitrary JavaScript, NaN for undefined results.',
  'Quadratic roots/vertex/integral, cubic turning points, trigonometric/exponential values, singularity handling, domain rejection.',
  'Orbital circular speed and period, eccentricity, escape classification, energy drift, non-finite input rejection.',
  'Gradient-descent first update, monotone convergence, slow learning rate, overshoot, divergence above η = 2, double-well basin jump.',
  'K-means determinism, nearest-centroid assignment, WCSS monotonicity, centroid means, convergence, parameter rejection.',
  'Registry defaults, every preset, every default comparison pair, Zod validation, AI-value sanitisation and cross-field checks.',
];

export default function About() {
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      {/* Intro */}
      <div className="max-w-3xl">
        <p className="eyebrow">About SimuVerse AI</p>
        <h1 className="mt-2 font-display font-semibold tracking-tight text-[color:rgb(var(--ui-ink))] ui-heading">
          Don’t just learn concepts. <span className="text-gradient">Experience them.</span>
        </h1>
        <p className="mt-5 text-[15px] leading-relaxed text-[color:rgb(var(--ui-copy))]">
          SimuVerse AI is an intelligent virtual STEM laboratory built around a simple conviction: a simulation should never be a black box, and an AI should never be the source of a numerical result. The mathematical engines are deterministic and tested; the language model’s role is to translate intent into a valid experiment and to explain the measurements the engine actually produced.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link to="/demo" className="btn-primary px-4 py-2.5 text-[13px]">
            See the competition demo
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link to="/studio" className="btn-secondary px-4 py-2.5 text-[13px]">
            Launch AI Studio
          </Link>
          <span className="inline-flex items-center gap-1.5 text-[13px] text-[color:rgb(var(--ui-muted))]">
            <FlaskConical className="h-3.5 w-3.5 text-[color:rgb(var(--ui-accent))]" aria-hidden="true" />
            {simulations.length} working simulations · no account required
          </span>
        </div>
      </div>

      {/* Principles */}
      <section className="mt-12 grid gap-4 md:grid-cols-3" aria-label="Design principles">
        {[
          { icon: Cpu, title: 'Mathematics owns the numbers', body: 'Every measurement, graph point and summary figure is computed by a simulation engine. The Copilot receives those values as context and is instructed not to invent numbers.' },
          { icon: ShieldCheck, title: 'AI proposes, validation disposes', body: 'A planner may only select a registry id. The server coerces types, checks ranges and cross-field rules with Zod, and repairs untrusted values with an explicit caveat. Unknown ids become an honest “unsupported” result.' },
          { icon: BookOpen, title: 'A learning cycle, not a toy', body: 'Predict → Experiment → Observe → Explain → Reflect asks the learner to commit before testing, then compare a real prediction with a real measurement. That loop is the product, not an add-on.' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.title} className="rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))] p-5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[color:rgb(var(--ui-accent)/0.2)] bg-[color:rgb(var(--ui-accent)/0.07)] text-[color:rgb(var(--ui-accent))]">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="mt-4 font-display text-lg font-semibold text-[color:rgb(var(--ui-ink))]">{item.title}</h2>
              <p className="mt-2 text-[13px] leading-relaxed text-[color:rgb(var(--ui-muted))]">{item.body}</p>
            </article>
          );
        })}
      </section>

      {/* AI modes */}
      <section id="ai" className="mt-14 scroll-mt-24" aria-labelledby="ai-title">
        <p className="eyebrow">Two honest modes</p>
        <h2 id="ai-title" className="mt-2 font-display text-3xl font-semibold tracking-tight text-[color:rgb(var(--ui-ink))]">
          Live AI when a server key exists. Offline Demo Mode when it does not.
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[color:rgb(var(--ui-copy))]">
          The application stays fully functional without any AI provider. What changes is only how a prompt becomes a configuration and how the Copilot phrases its explanation. The mode is shown in the navigation bar, in the Studio proposal, in every Copilot reply and in the footer.
        </p>
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <article className="rounded-lg border border-[color:rgb(var(--ui-success)/0.2)] bg-[color:rgb(var(--ui-success)/0.045)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-xl font-semibold text-[color:rgb(var(--ui-ink))]">Live AI mode</h3>
              <ModeBadge />
            </div>
            <ul className="mt-4 space-y-2.5">
              {[
                'Activated only when OPENAI_API_KEY is set on the server. Only the explicitly allowlisted TokenRouter free model can be configured.',
                'The server calls TokenRouter’s OpenAI-compatible Chat Completions endpoint. The public model identifier may be displayed; the credential stays on the server.',
                'The experiment planner receives the registry of implemented simulations with every parameter range, unit and option. It must return a structured draft with a real simulation id or status “unsupported”.',
                'The draft is parsed, Zod-validated and passed through the same parameter sanitiser used for untrusted input. Unknown ids, bad numbers and inconsistent combinations are rejected or repaired with caveats.',
                'The Copilot prompt contains the simulation id, model assumptions, formulas, current parameters, computed measurements, engine summary and graph descriptions. It is instructed to use only those numbers and to state uncertainty.',
                'The configured free model accepts text only. Preview textbook images locally in the Studio and describe the diagram, labels or equations in the prompt.',
                'Transient provider failures are retried before output starts. If the request still fails, the application shows the error without switching models.',
              ].map((line) => (
                <li key={line} className="flex gap-2.5 text-[13px] leading-relaxed text-[color:rgb(var(--ui-copy))]">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[color:rgb(var(--ui-success))]" aria-hidden="true" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </article>
          <article className="rounded-lg border border-[color:rgb(var(--ui-warn)/0.2)] bg-[color:rgb(var(--ui-warn)/0.035)] p-5">
            <h3 className="font-display text-xl font-semibold text-[color:rgb(var(--ui-ink))]">Offline Demo Mode</h3>
            <ul className="mt-4 space-y-2.5">
              {[
                'Always available. If the API server cannot be reached, the browser falls back to the same deterministic matcher locally and labels the result as offline.',
                'Natural-language prompts are matched by explicit keyword rules and numeric extraction — for example “pendulum … Moon” selects the simple pendulum with g = 1.62 m/s². The result is not presented as a live model response.',
                'Only registry simulations can be returned. A request for something unimplemented, such as a standing-wave cavity, returns an honest unsupported result with genuinely related labs — never a silent substitution.',
                'All seven simulations, all graphs, comparison mode, K-means step mode, saved experiments, exports and the five-stage learning cycle work without any network connection.',
                'Copilot replies are locally authored and grounded in the supplied computed measurements. A “Predict a change” reply compares the current run with the default run using the deterministic engine.',
                'The offline matcher covers the example prompts and common variants. It is intentionally conservative: a prompt that does not clearly match gets an unsupported response and suggestions, not a guess.',
              ].map((line) => (
                <li key={line} className="flex gap-2.5 text-[13px] leading-relaxed text-[color:rgb(var(--ui-copy))]">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[color:rgb(var(--ui-warn))]" aria-hidden="true" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-ink)/0.022)] px-4 py-3 text-[13px] leading-relaxed text-[color:rgb(var(--ui-muted))]">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[color:rgb(var(--ui-muted))]" aria-hidden="true" />
          <span>
            <span className="font-semibold text-[color:rgb(var(--ui-copy))]">Verification note:</span> Live mode depends on TokenRouter availability and your account’s free-tier limits. The navigation badge indicates configuration, not a provider health check.
          </span>
        </div>
      </section>

      {/* Architecture */}
      <section id="architecture" className="mt-14 scroll-mt-24" aria-labelledby="architecture-title">
        <p className="eyebrow">Project architecture</p>
        <h2 id="architecture-title" className="mt-2 font-display text-3xl font-semibold tracking-tight text-[color:rgb(var(--ui-ink))]">
          One registry. Separate engines, renderers and AI.
        </h2>
        <div className="mt-6 grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="min-w-0 rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))] p-5">
            <h3 className="font-display text-lg font-semibold text-[color:rgb(var(--ui-ink))]">Source map</h3>
            <div className="mt-3 space-y-2.5 font-mono text-[13px] leading-relaxed text-[color:rgb(var(--ui-muted))]">
              {[
                ['src/simulations/registry.ts', 'single source of truth; builds each Zod schema, category list and exports'],
                ['src/simulations/<lab>/engine.ts', 'pure mathematical computation, validation and tests — no React, no DOM, no AI'],
                ['src/simulations/<lab>/meta.ts', 'parameters, presets, learning content, formulas, misconceptions, assumptions'],
                ['src/components/renderers/', 'one Canvas renderer per lab; receives a typed computed result and a time value'],
                ['src/components/SimulationStage.tsx', 'requestAnimationFrame clock, play/pause, speed, restart, fullscreen'],
                ['src/components/ParameterPanel.tsx', 'responsive sliders, numeric fields with clamping and validation, presets'],
                ['src/components/LearningCycle.tsx', 'Predict → Experiment → Observe → Explain → Reflect workflow'],
                ['src/lib/validation.ts', 'Zod schema builder, sanitiseParams with caveats, safe control coercion'],
                ['src/lib/demoAi.ts', 'deterministic offline planner and context-grounded Copilot'],
                ['src/lib/aiConfig.ts', 'AI draft schema, registry guard, finalisation and image-analysis fields'],
                ['server/app.ts + config.ts', 'Express API, startup validation, CORS and request limits'],
                ['server/tokenrouter.ts + prompts.ts', 'server-only TokenRouter client, streaming, bounded history and retries'],
                ['tests/', 'engine unit tests, registry/preset checks, validation and planner tests'],
              ].map(([file, role]) => (
                <div key={file} className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                  <span className="min-w-0 [overflow-wrap:anywhere] text-[color:rgb(var(--ui-accent)/0.85)] sm:w-[220px] sm:shrink-0">{file}</span>
                  <span className="font-sans text-[12px] leading-relaxed text-[color:rgb(var(--ui-muted))]">{role}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-4">
            <div className="rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))] p-5">
              <h3 className="font-display text-lg font-semibold text-[color:rgb(var(--ui-ink))]">Why the separation matters</h3>
              <ul className="mt-3 space-y-2.5">
                {[
                  'Engines are pure TypeScript functions. They can be unit-tested without a browser, called by the API for Copilot context, and re-run later for exports without opening the UI.',
                  'Renderers never compute measurements. They draw the engine’s output, so a chart, a measurement card and a comparison summary cannot disagree with one another.',
                  'The AI layer never computes measurements either. It receives them as data. Swapping the provider or disabling AI entirely cannot change a single scientific result.',
                  'Each simulation entry carries its own Zod schema, built from the same parameter specs that drive its controls, so UI, server validation and AI sanitisation share one contract.',
                ].map((line) => (
                  <li key={line} className="flex gap-2.5 text-[13px] leading-relaxed text-[color:rgb(var(--ui-copy))]">
                    <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[color:rgb(var(--ui-accent))]" aria-hidden="true" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))] p-5">
              <h3 className="font-display text-lg font-semibold text-[color:rgb(var(--ui-ink))]">Runtime shape</h3>
              <div className="mt-3 flex flex-col gap-2 text-[13px]">
                {[
                  ['Browser', 'React 18 · TypeScript · Tailwind CSS · Framer Motion · Lucide · Recharts · KaTeX · HTML Canvas'],
                  ['API', 'Node.js · Express · Zod · dotenv · server-side TokenRouter REST (no SDK dependency)'],
                  ['Build & test', 'Vite 6 · Vitest 5 · TypeScript strict mode · tsx'],
                  ['Persistence', 'localStorage for saved experiments, recent generations and preferences; no database, no account'],
                ].map(([label, body]) => (
                  <div key={label} className="flex flex-col gap-0.5 rounded-lg border border-[color:rgb(var(--ui-line)/0.45)] bg-[color:rgb(var(--ui-ink)/0.02)] px-3 py-2 sm:flex-row sm:gap-3">
                    <span className="shrink-0 font-mono text-xs text-[color:rgb(var(--ui-accent)/0.8)] sm:w-24">{label}</span>
                    <span className="text-[color:rgb(var(--ui-muted))]">{body}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Accuracy */}
      <section id="accuracy" className="mt-14 scroll-mt-24" aria-labelledby="accuracy-title">
        <p className="eyebrow">Scientific accuracy</p>
        <h2 id="accuracy-title" className="mt-2 font-display text-3xl font-semibold tracking-tight text-[color:rgb(var(--ui-ink))]">
          Models, numerical methods and what is measured.
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[color:rgb(var(--ui-copy))]">
          Every laboratory states its assumptions in the Copilot context and in its learning content. Measurements are computed by the engine, never read from the animation, and reference scenarios are covered by unit tests. The table below is the short technical version.
        </p>
        <div className="mt-6 overflow-x-auto rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))]">
          <table className="w-full min-w-[920px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[color:rgb(var(--ui-line)/0.63)] text-xs text-[color:rgb(var(--ui-muted)/0.88)]">
                <th className="px-4 py-3 font-semibold">Simulation</th>
                <th className="px-4 py-3 font-semibold">Model</th>
                <th className="px-4 py-3 font-semibold">Key relation</th>
                <th className="px-4 py-3 font-semibold">Numerical method &amp; checks</th>
              </tr>
            </thead>
            <tbody>
              {MODELS.map((row) => (
                <tr key={row.id} className="border-b border-[color:rgb(var(--ui-line)/0.45)] align-top last:border-0">
                  <td className="px-4 py-4 font-mono text-xs text-[color:rgb(var(--ui-accent)/0.85)]">{row.id}</td>
                  <td className="px-4 py-4 text-[13px] font-medium text-[color:rgb(var(--ui-copy))]">{row.model}</td>
                  <td className="px-4 py-4 text-[12px] text-[color:rgb(var(--ui-accent))]">
                    <MathText latex={row.equation} />
                  </td>
                  <td className="px-4 py-4 text-[12px] leading-relaxed text-[color:rgb(var(--ui-muted))]">{row.method}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))] p-5">
            <h3 className="font-display text-lg font-semibold text-[color:rgb(var(--ui-ink))]">What the automated tests cover</h3>
            <ul className="mt-3 space-y-2">
              {TESTS.map((line) => (
                <li key={line} className="flex gap-2.5 text-[12px] leading-relaxed text-[color:rgb(var(--ui-copy))]">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[color:rgb(var(--ui-success))]" aria-hidden="true" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))] p-5">
            <h3 className="font-display text-lg font-semibold text-[color:rgb(var(--ui-ink))]">Reference checks you can repeat</h3>
            <ul className="mt-3 space-y-3 text-[13px] leading-relaxed text-[color:rgb(var(--ui-copy))]">
              <li>
                <span className="font-semibold text-[color:rgb(var(--ui-ink))]">Pendulum, 1 m and small angle:</span> T₀ = 2π√(1/9.81) ≈ 2.006 s; the engine returns 2.006 s. At 10° the nonlinear correction is about +0.19%.
              </li>
              <li>
                <span className="font-semibold text-[color:rgb(var(--ui-ink))]">Waves, 3 m and 4 m at 90°:</span> the resultant amplitude is √(3² + 4²) = 5.00 m.
              </li>
              <li>
                <span className="font-semibold text-[color:rgb(var(--ui-ink))]">Circular orbit at 2.0×10⁷ m around 1 M⊕:</span> v_c = 4.465 km/s and T ≈ 7.82 hours. The integrator holds the radius to within 0.1% and reports relative energy drift well below 0.01%.
              </li>
              <li>
                <span className="font-semibold text-[color:rgb(var(--ui-ink))]">Matrix rotation by 90°:</span> det = 1, trace = 0, eigenvalues ±i, no real eigenvectors. Reflection across y = x has det = −1 and eigenvectors along (1, 1) and (1, −1).
              </li>
              <li>
                <span className="font-semibold text-[color:rgb(var(--ui-ink))]">Quadratic f(x) = x² − 2x on [−3, 1]:</span> roots 0 and 2, vertex x = 1, and ∫ = 52/3 ≈ 17.3333.
              </li>
              <li>
                <span className="font-semibold text-[color:rgb(var(--ui-ink))]">Gradient descent, quadratic bowl, x₀ = −1, η = 0.30:</span> first update lands at x = −0.40. η = 1.20 overshoots to 1.40 then 0.92 and still converges; η = 2.10 diverges.
              </li>
              <li>
                <span className="font-semibold text-[color:rgb(var(--ui-ink))]">K-means, three blobs, k = 3:</span> WCSS is non-increasing at every centroid update and the final centroids equal the means of their assigned points.
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Privacy & security */}
      <section className="mt-14" aria-labelledby="security-title">
        <p className="eyebrow">Privacy, safety &amp; limits of the prototype</p>
        <h2 id="security-title" className="mt-2 font-display text-3xl font-semibold tracking-tight text-[color:rgb(var(--ui-ink))]">
          What we deliberately do not do.
        </h2>
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-panel))] p-5">
            <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-[color:rgb(var(--ui-ink))]">
              <Lock className="h-4 w-4 text-[color:rgb(var(--ui-success))]" aria-hidden="true" />
              Security &amp; privacy choices
            </h3>
            <ul className="mt-3 space-y-2.5">
              {[
                'API credentials live only in server environment variables. The Vite client contains no key and never calls TokenRouter directly.',
                'AI output is treated as untrusted data: it is parsed as JSON, validated with Zod and checked against the simulation registry before any parameter is accepted.',
                'User-supplied functions are compiled by a small whitelist parser. No eval, no Function constructor, no generated JavaScript. KaTeX runs with trust disabled.',
                'AI endpoints enforce a JSON body limit, an explicit origin policy and configurable rate limits per connection IP.',
                'Textbook images are only previewed locally and never sent to the server or provider.',
                'Saved experiments and recent generations are stored in this browser’s localStorage. There is no account, analytics script or database in the prototype.',
                'Unexpected server errors return generic messages; API keys, prompts and image bytes are never included in error logs.',
              ].map((line) => (
                <li key={line} className="flex gap-2.5 text-[13px] leading-relaxed text-[color:rgb(var(--ui-copy))]">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[color:rgb(var(--ui-success))]" aria-hidden="true" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
          <div id="limitations" className="scroll-mt-24 rounded-lg border border-[color:rgb(var(--ui-warn)/0.2)] bg-[color:rgb(var(--ui-warn)/0.035)] p-5">
            <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-[color:rgb(var(--ui-ink))]">
              <CircleAlert className="h-4 w-4 text-[color:rgb(var(--ui-warn))]" aria-hidden="true" />
              Known limitations
            </h3>
            <ul className="mt-3 space-y-2.5">
              {[
                'Seven simulations are implemented: three in Physics, two in Mathematics and two in Artificial Intelligence. Computer Science and Chemistry are roadmap categories and are never labelled as available.',
                'Gradient descent is one-dimensional and uses two analytic loss functions. It illustrates learning-rate stability; it is not a neural-network trainer.',
                'K-means uses synthetic two-dimensional data, Euclidean distance and a user-chosen k. It does not compute the silhouette score or choose k automatically.',
                'The orbital lab is a two-body point-mass model with a fixed central body. It omits drag, oblateness, third bodies, collisions with a surface and relativity.',
                'The wave lab models two co-propagating travelling waves in a shared non-dispersive medium. Standing waves in a cavity and 2D diffraction are not simulated.',
                'The function explorer differentiates numerically and may be inaccurate at genuine singularities; integrals across an undefined or unbounded point are reported as not finite. Multiplication must be explicit (2*x, not 2x).',
                'The matrix lab is limited to real 2×2 matrices. Complex eigenvectors are reported as a conjugate pair but not drawn as real directions.',
                'Live AI depends on a valid TokenRouter key and free-tier availability. With no key the app uses clearly labelled Demo Mode; neither mode sends image data.',
                'Saved experiments live in this browser’s local storage and do not sync across devices or survive clearing site data.',
                'Accessibility was built in (labels, keyboard controls, focus styles, reduced-motion handling, shape-plus-colour encodings) but has not yet been formally audited with assistive-technology users.',
              ].map((line) => (
                <li key={line} className="flex gap-2.5 text-[12px] leading-relaxed text-[color:rgb(var(--ui-copy))]">
                  <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[color:rgb(var(--ui-warn))]" aria-hidden="true" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="mt-12 flex flex-col items-start justify-between gap-4 rounded-lg border border-[color:rgb(var(--ui-accent)/0.2)] p-6 sm:flex-row sm:items-center sm:p-8 bg-[color:rgb(var(--ui-panel))]">
        <div>
          <p className="eyebrow">Ready to test it yourself?</p>
          <h2 className="mt-2 font-display text-2xl font-semibold text-[color:rgb(var(--ui-ink))] sm:text-3xl">The best way to understand SimuVerse AI is to run an experiment.</h2>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2.5">
          <Link to="/demo" className="btn-primary px-4 py-2.5 text-[13px]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Open competition demo
          </Link>
          <Link to="/studio" className="btn-secondary px-4 py-2.5 text-[13px]">
            Launch AI Studio
          </Link>
        </div>
      </section>
    </div>
  );
}