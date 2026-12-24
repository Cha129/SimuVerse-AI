# SimuVerse AI — Intelligent Virtual STEM Laboratory

**Don’t just learn concepts. Experience them.**

SimuVerse AI turns natural-language prompts and typed descriptions of textbook diagrams into working scientific experiments. It combines an optional server-side TokenRouter planner, a validated simulation registry, seven deterministic mathematical engines, live Canvas visualisation, interactive graphs, a context-grounded AI Copilot, comparison mode, and a five-stage learning cycle.

The application works fully without an AI key in a clearly labelled **offline Demo Mode**. No account or database is required.

---

## Quick start

Requirements: **Node.js 22.12+, 24.x, or 26+** (tested on Node 26) and npm. Run these commands from the directory with `.env`, `package.json`, and `server/`. The nested `SimuVerse-AI-Codebase/simuverse-ai` source copy is kept compatible, but run the commands in the outer application directory to use its existing `.env`.

```bash
npm ci
# Only if .env does not already exist: cp .env.example .env
# For Live AI, enter your TokenRouter credential as OPENAI_API_KEY in .env.
npm run dev               # API on :3000 + Vite frontend on http://localhost:5173
```

Open **http://localhost:5173**.

For a production-style run that serves the built frontend and API from one port:

```bash
npm run build
npm start                 # http://localhost:3000
```

Other scripts:

| Command | Purpose |
|---|---|
| `npm run dev:web` | Vite frontend only (API calls fall back to in-browser Demo Mode if the API is not running) |
| `npm run dev:server` | Express API only (`tsx watch server/index.ts`) |
| `npm run typecheck` | Strict TypeScript check, no emit |
| `npm test` | Vitest unit and integration tests |
| `npm run test:watch` | Vitest watch mode |
| `npm run preview` | Vite preview of `dist/`, proxies `/api` when the API server is running |

---

## Environment variables

See `.env.example`. Copy it to `.env`; never commit `.env`.

| Variable | Purpose |
|---|---|
| `AI_PROVIDER`, `OPENAI_BASE_URL`, `OPENAI_MODEL`, `AI_MODEL_NAME` | `tokenrouter`, `https://api.tokenrouter.com/v1`, and `deepseek/deepseek-v4.1-flash-1214-free`; the optional model name alias must match. Requests follow no redirects. |
| `OPENAI_API_KEY` | Server-only TokenRouter credential. Leave blank for deterministic Demo Mode. |
| `AI_FREE_ONLY`, `AI_ALLOW_PAID_MODELS`, `AI_FALLBACK_ENABLED` | Must be `true`, `false`, and `false`; the server refuses a different provider or model. |
| `AI_TEMPERATURE`, `AI_TOP_P` | Sampling controls. If the provider explicitly rejects an optional parameter, a permitted retry omits optional sampling and usage fields for the process lifetime. |
| `AI_MAX_OUTPUT_TOKENS`, `AI_MAX_CONTEXT_TOKENS` | Output ceiling and combined context budget, checked conservatively by estimated input size. |
| `AI_STREAM`, `AI_INCLUDE_USAGE` | Use upstream streaming and request usage when supported. Browser-facing Copilot streaming uses server-sent events; Studio validates complete JSON before displaying a proposal. Usage counts are diagnostic only. |
| `AI_TIMEOUT_MS`, `AI_MAX_RETRIES`, `AI_RETRY_DELAY_MS`, `AI_EXPONENTIAL_BACKOFF` | One deadline across queueing, retries and the response body; retries respect `Retry-After` and never replay output already received. |
| `AI_MAX_CONCURRENT_REQUESTS` | In-process upstream concurrency with a bounded FIFO queue; identical concurrent requests from the same IP are rejected. |
| `RATE_LIMIT_ENABLED`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS` | In-process per-IP limits. Forwarded addresses are ignored by default. |
| `TRUST_PROXY_IPS` | Optional comma-separated exact immediate proxy IPs. Set only when the backend is isolated and that proxy overwrites `X-Forwarded-For` with the verified client IP. |
| `AI_MEMORY_ENABLED`, `AI_MAX_HISTORY_MESSAGES`, `AI_SYSTEM_PROMPT` | Keep recent complete Copilot turns within the budget, scoped in the browser to the current experiment context. The server does not persist chats. The configured prompt is additional guidance; feature-specific rules take precedence. |
| `NODE_ENV`, `HOST`, `PORT`, `CORS_ORIGIN` | Runtime mode, bind host, API port and comma-separated exact allowed browser origins. Vite proxies to that API host and port. |
| `LOG_LEVEL`, `DEBUG`, `LOG_API_KEYS`, `LOG_USER_MESSAGES` | Diagnostic verbosity; sensitive logging flags must be `false`. No raw provider errors, credentials or prompts are logged. |

`/api/status` reports app configuration, not the result of an upstream probe. A provider error is shown to the user; it does not switch models. Demo Mode runs without a key and can run locally when the API server itself cannot be reached. See TokenRouter’s [setup documentation](https://www.tokenrouter.com/docs/openclaw-setup/), [free model listing](https://www.tokenrouter.com/models/deepseek/deepseek-v4.1-flash-1214-free/) and [rate limits](https://www.tokenrouter.com/docs/rate-limits-concurrency/).

---

## What is implemented

### Pages

- **Landing** (`/`) — hero with a working miniature pendulum simulation, subject categories with honest availability counts, prompt-to-experiment pipeline, learning-cycle explanation, comparison band, feature overview, CTAs. No fabricated testimonials, user counts or performance statistics.
- **AI Simulation Studio** (`/studio`) — prompt field, six example prompts, subject guidance, difficulty, optional local textbook image preview, example prompts, loading/error/retry states, proposal panel, recent generations (localStorage), clear Live AI vs Demo Mode indicators, a text-description path for textbook diagrams.
- **Interactive Laboratory** (`/lab/:simulationId`) — three-panel desktop workspace: controls, simulation, Copilot; collapsible side panels and stacked mobile layout; presets, sliders, numeric inputs with units and descriptions, reset; Canvas stage with play/pause, restart, speed, fullscreen; live measurement cards; Recharts graphs; K-means step mode; save dialog; five-stage learning cycle below the workspace.
- **Simulation Library** (`/library`) — search, category tabs (Physics, Mathematics, AI, Computer Science, Chemistry), difficulty filter, computed preview per card. Only implemented simulations are labelled available; Computer Science and Chemistry show an honest roadmap empty state.
- **My Experiments** (`/experiments`) — saved configurations in localStorage; open, rename, duplicate, delete, search; export JSON and CSV.
- **Comparison Mode** (`/compare/:simulationId`) — two independent parameter panels, synchronised play/pause/restart/speed, side-by-side Canvas, measurements and charts, and a deterministic summary grounded in the two computed runs.
- **Competition Demo** (`/demo`) — three launchable demos, a guided tour bar that carries judges from one demo to the next, architecture diagram, suggested 3-minute presentation flow.
- **About** (`/about`) — principles, Live AI vs Demo Mode, source map, accuracy table, numerical methods, automated test coverage, reference checks, security/privacy choices and known limitations.
- 404 page.

### Working simulations (7)

| # | Simulation | Category | Parameters / features |
|---|---|---|---|
| 1 | **Simple Pendulum** | Physics | Length, gravity (Earth/Moon/Mars presets), initial angle, bob mass, damping. Nonlinear RK4 integration, elliptic period via AGM, measured period from zero crossings, energy visualisation, small-angle comparison. |
| 2 | **Wave Interference** | Physics | Amplitudes, frequencies, wave speed, phase difference. Real-time component and resultant waves, constructive/destructive/partial/beats classification, λ = v/f derived readouts, 3–4–5 quadrature preset. |
| 3 | **Orbital Mechanics** | Physics | Central mass (M⊕), launch distance (10⁷ m), tangential speed (km/s). Velocity-Verlet integration, circular/elliptical/parabolic/hyperbolic classification, live velocity and gravity vectors, specific energy, eccentricity, Kepler period, measured energy drift. |
| 4 | **Matrix Transformations** | Mathematics | Live 2×2 matrix editor, presets for rotation, reflection, scaling, shear and singular projection. Original and transformed grid, basis-vector images, transformed unit square, determinant, trace, rank, eigenvalues (real or complex pair), real eigenvector lines, area scale and orientation. |
| 5 | **Function Explorer** | Mathematics | Safe expression parser (no `eval`), quadratic/cubic/trigonometric/exponential/custom families, coefficients a–d, domain, point x₀. Function, derivative, tangent, signed integral, roots, critical points. |
| 6 | **Gradient Descent** | Artificial Intelligence | Quadratic bowl and double well; learning rate, starting x, maximum iterations. Actual gradient updates, animated path, current iterate/gradient/loss, loss-vs-iteration chart, fixed learning-rate comparison, slow/stable/overshoot/divergence and basin-jump presets. |
| 7 | **K-Means Clustering** | Artificial Intelligence | k, dataset size, distribution (blobs/uniform/rings/elongated), k-means++ or random init, max iterations, seed. Seeded synthetic data, real Lloyd iterations, discrete assign/update frames, step mode, colour **and** shape cluster encoding, WCSS chart. |

All simulations support comparison mode.

### AI features

- **Experiment generation** — natural language → one validated configuration. The model can only choose ids from the registry; unknown ids become `unsupported`. Parameters are coerced and range-checked; invalid values are repaired with visible caveats, never silently retained.
- **AI Copilot** — eight quick actions plus free text: explain experiment, explain mathematics, predict a change, interpret the graph, suggest an experiment, conceptual quiz, misconceptions, real-world applications. The prompt includes simulation id, assumptions, overview, objectives, formulas, current parameters, computed measurements, engine summary and graph descriptions. The model is instructed to cite only supplied measurements and to state uncertainty. Each reply shows whether it was Live AI or offline demo guidance; replies are marked stale if parameters change afterwards.
- **Textbook diagram workflow** — preview the image locally and enter its labels, equations or description in the Studio. The free model is text-only; `/api/analyze-image` returns `415 IMAGE_UNSUPPORTED` and no image is sent upstream.
- **Offline Demo Mode** — deterministic keyword/numeric planner and locally authored, measurement-grounded Copilot. No network or API key required. Does not fabricate live AI claims.

### Educational features

- Five-stage **Predict → Experiment → Observe → Explain → Reflect** learning cycle with locked predictions, live actual measurements, side-by-side prediction vs result, explanation, equations, follow-up challenge, misconception callout, reflection textarea, and repeat-experiment control.
- Comparison summaries for every simulation built from actual computed results (period ratios, interference amplitudes, orbital elements, determinants/eigenvalues, integrals and slopes, convergence/divergence, WCSS).
- Exports: JSON (experiment, parameters, assumptions, formulas, summary, measurements) and CSV (parameters + measurements) regenerated by re-running the engine.

---

## Project architecture

```
.
├─ index.html
├─ package.json
├─ tailwind.config.js / postcss.config.js
├─ vite.config.ts / vitest.config.ts / tsconfig.json
├─ .env.example
├─ server/
│  ├─ index.ts              Server entry point
│  ├─ config.ts             Startup validation and free-model allowlist
│  ├─ app.ts                Express routes, validation, CORS, limits and static serving
│  ├─ tokenrouter.ts        Server-only OpenAI-compatible client and queue
│  └─ prompts.ts            Registry guide and task prompts
├─ src/
│  ├─ main.tsx / App.tsx / index.css
│  ├─ pages/                Landing, Studio, Lab, Compare, Library,
│  │                        MyExperiments, Demo, About, NotFound
│  ├─ components/
│  │  ├─ Layout.tsx, ModeBadge.tsx, DemoTourBar.tsx, MiniPreview.tsx
│  │  ├─ ParameterPanel.tsx, SimulationStage.tsx, ResultCharts.tsx
│  │  ├─ Copilot.tsx, LearningCycle.tsx, MathText.tsx, icons.tsx
│  │  └─ renderers/         Canvas helpers + one renderer per simulation
│  ├─ lib/
│  │  ├─ validation.ts      Zod schema builder, validateParams, sanitizeParams
│  │  ├─ aiConfig.ts        AI draft Zod schema, registry guard, finalisation helpers
│  │  ├─ demoAi.ts          Offline experiment planner + offline Copilot
│  │  ├─ api.ts             Browser API client with offline fallback
│  │  ├─ aiStatus.tsx       AI status context
│  │  ├─ storage.ts         localStorage + JSON/CSV exports
│  │  ├─ compare.ts         Deterministic comparison summaries
│  │  ├─ demos.ts           Guided competition demo definitions
│  │  ├─ format.ts / hooks.ts
│  └─ simulations/
│     ├─ types.ts           Shared types
│     ├─ registry.ts        Single source of truth; builds each Zod schema
│     ├─ simplePendulum/    engine.ts + meta.ts
│     ├─ waveInterference/  engine.ts + meta.ts
│     ├─ orbitalMechanics/  engine.ts + meta.ts
│     ├─ matrixTransformations/ engine.ts + meta.ts
│     ├─ functionExplorer/  parser.ts + engine.ts + meta.ts
│     ├─ gradientDescent/   engine.ts + meta.ts
│     └─ kmeansClustering/  engine.ts + meta.ts
└─ tests/                   Vitest simulation, browser transport and API tests
```

### Separation of concerns

- **Engines** are pure TypeScript functions with no React, DOM or AI dependencies. They validate their inputs, reject non-finite/non-physical values and compute all measurements and graph series.
- **Renderers** only draw an engine result at a given simulation time. They never compute scientific measurements.
- **Metadata** (`meta.ts`) defines controls, presets, units, objectives, assumptions, formulas, misconceptions, real-world links, prediction question and challenge. The registry builds a Zod schema from the same parameter specs used by the UI and the server.
- **AI** never computes a measurement. It receives computed values as context, or proposes a configuration that is validated before use.
- **The server** owns secrets, rate limiting, request limits and TokenRouter calls. The browser bundle contains no API key.

---

## AI experiment pipeline

1. **Browser** sends `POST /api/generate` with prompt, optional subject and difficulty.
2. **Server** picks Live AI or Demo Mode:
   - *Live AI*: sends the request and the full simulation registry guide (ids, descriptions, parameter keys/ranges/units/options/defaults) to TokenRouter with a JSON-only instruction; no provider-specific response format is required.
   - *Demo Mode*: deterministic keyword/numeric matcher; only registry ids are possible.
3. **Response validation**: model output is parsed as JSON (code fences tolerated), validated by `aiDraftSchema` (Zod), and passed through `finalizeAiDraft`.
4. **Registry guard**: a supported response must name a real simulation id. An unknown or unsupported request becomes `unsupported` with honest explanation and up to three related implemented labs — never a silent substitution.
5. **Parameter validation**: supplied values are coerced (numeric strings accepted), range/integer/select checks applied, cross-field rules run (`postValidate`). Invalid individual values fall back to defaults with caveats; an inconsistent combination restores defaults.
6. **Frontend** presents the proposal: validated parameters, objectives, prediction question, caveats, mode badge. Nothing launches until the user chooses “Open in Laboratory”.
7. **Laboratory**: the deterministic engine computes the run; the user can change any parameter.

The **Copilot** endpoint computes the run on the server from validated parameters, then:
- Live AI: sends verified experiment context and (if enabled) bounded recent turns to TokenRouter. Markdown streams as it arrives; optional follow-up and uncertainty metadata is validated separately.
- Demo Mode: uses `demoCopilot`, which quotes only supplied measurements and, for predictions, compares the current run with a default run computed by the engine.

If the free provider fails, the server reports a safe error code. An interrupted Copilot stream keeps any text that already reached the browser.

---

## Mathematical models and assumptions

Assumptions are also shown inside the product (Copilot context, learning content, About page).

### Simple Pendulum

- Equation of motion: `θ″ = −(g/L) sin θ − b θ′` (linear viscous damping `b` in s⁻¹).
- Integrated with classical fourth-order Runge–Kutta, 240 steps per nominal second, for four exact nonlinear periods.
- Small-angle period: `T₀ = 2π√(L/g)`.
- Nonlinear period: `T = 4√(L/g) K(sin(θ₀/2))`, `K` evaluated by the arithmetic–geometric mean.
- Period reported: measured from upward zero crossings of θ(t) (for damped runs, which are not strictly periodic) or the elliptic period for undamped runs; the small-angle value is shown separately.
- Energy: `E = ½mL²θ′² + mgL(1 − cos θ)`, measured from the lowest point.
- Assumptions: massless inextensible string, point mass, frictionless pivot, uniform gravity, vertical plane, linear drag, start from rest.

### Wave Interference

- `y₁(x,t) = A₁ cos(k₁x − ω₁t)`, `y₂(x,t) = A₂ cos(k₂x − ω₂t + φ)` with `k = 2π/λ`, `ω = 2πf`, `λ = v/f`.
- Resultant: pointwise sum; when `f₁ = f₂`, `A = √(a₁² + a₂² + 2a₁a₂ cos φ)`.
- Classification: beats when `|f₁ − f₂| > 10⁻⁹ Hz`; constructive within ±10°; destructive within ±10° of 180°; otherwise partial.
- Assumptions: co-propagating coherent sinusoidal waves, same non-dispersive medium, zero loss, linear superposition.

### Orbital Mechanics

- Two-body point-mass gravity, tangential prograde launch: `a = −(μ/r³) r`, `μ = G M`, `G = 6.6743×10⁻¹¹`, `M⊕ = 5.9722×10²⁴ kg`.
- Symplectic velocity Verlet, 3600 steps over three circular periods at the launch radius; integration stops if `r > 10 r₀` or `r < 0.03 r₀`.
- Derived: `ε = v₀²/2 − μ/r₀`, `h = r₀v₀`, `a = −μ/(2ε)`, `e = √(1 + 2εh²/μ²)`, `T = 2π√(a³/μ)`, periapsis/apoapsis.
- Classification: circular if within 0.4% of circular speed or `e < 0.004`; unbound if `ε ≥ 0`.
- Assumptions: fixed central body (no back-reaction), no drag/thrust/oblateness/third bodies, no surface collision or relativity.

### Matrix Transformations

- `M = [[a, b], [c, d]]`; columns are `M·e₁ = (a, c)` and `M·e₂ = (b, d)`.
- `det = ad − bc`, `tr = a + d`; eigenvalues solve `λ² − tr·λ + det = 0`; eigenvectors from `(M − λI)v = 0`, normalised.
- Complex eigenvalue pairs are reported and no real eigenvector line is drawn. Scalar matrices display one representative eigen-direction with the note “all directions”.
- Rank: 2 if `|det| > 10⁻¹⁰`, 0 if all entries vanish, else 1.

### Function Explorer

- Expressions are tokenised and compiled to RPN by a whitelist parser. Allowed: numbers, `x, a, b, c, d, pi, e`, `+ − * / ^`, parentheses, and `sin cos tan asin acos atan sinh cosh tanh exp ln log sqrt abs`. Multiplication must be explicit.
- Limits: 200 characters, 140 tokens, nesting depth 24. No `eval`, no `Function`, no arbitrary JavaScript. Non-finite results become `NaN`.
- Derivative: central difference `(f(x+h) − f(x−h))/(2h)` with `h = 10⁻⁵·max(1, |x|)`; one-sided fallback near domain edges.
- Sampling: 500 intervals across the domain.
- Roots: sign changes (bisection) plus even-multiplicity touches found by golden-section minimisation of `|f|`.
- Critical points: sign changes of the numerical derivative plus touches of `f′`; constant functions are handled specially.
- Definite integral: composite Simpson with 2000 subintervals from domainMin to x₀. If any node is non-finite or exceeds `10⁷` in magnitude, the integral is reported as **Not finite** rather than guessed.
- `x₀` outside the domain is clamped for calculation and the summary says so.

### Gradient Descent

- Update: `xₖ₊₁ = xₖ − η f′(xₖ)`.
- Quadratic bowl: `f(x) = ½(x − 1)² + 0.25`, `f′(x) = x − 1`, minimum at `x = 1`.
- Double well: `f(x) = ¼x⁴ − ½x²`, `f′(x) = x³ − x`, minima at `x = ±1` (`f = −0.25`), barrier at `x = 0`.
- Convergence when `|f′| < 10⁻⁴`. Divergence when `|x| > 12`, `|f| > 10⁸`, or non-finite. Otherwise the iteration limit is reported as “Iteration limit” (not converged, not diverged).
- Stability: quadratic `0 < η < 2`; double well locally `η < 1` near minima.
- Fixed comparison rates: quadratic `[0.05, 0.30, 1.20]`; double well `[0.05, 0.20, 0.80]`, same initial x and iteration limit.

### K-Means Clustering

- Actual Lloyd iterations: init frame → assignment frame → centroid update frame → … until no assignment changes or iteration limit.
- Init: k-means++ (D² weighted sampling) or k distinct random data points. Deterministic mulberry32 RNG seeded by `seed`.
- Datasets on `[0, 10]²`: Gaussian blobs (three centres), uniform square, concentric rings, elongated rotated clouds. Same seed ⇒ identical data and initialisation.
- Empty clusters keep their previous centroid.
- WCSS = Σ points squared distance to assigned centroid; assignment and update steps cannot increase it. Convergence means no point changed label.
- Assumptions: Euclidean distance, equal feature scale, user-chosen k, synthetic 2D data.

---

## Automated tests

Run `npm test` for simulation, startup, transport and Express HTTP coverage.

- `tests/pendulum.test.ts` — small-angle and elliptic periods, amplitude correction, energy conservation, damping, √(L/g) scaling, invalid inputs.
- `tests/waves.test.ts` — λ = v/f, phasor amplitudes at 0°/90°/180°, classification, sample-by-sample superposition, beats, unequal-amplitude destructive interference, invalid inputs.
- `tests/matrix.test.ts` — basis image columns, rotation (complex eigenvalues), reflection (real eigenvectors, det −1), scaling, shear (repeated eigenvalue), singular rank-1 map, non-finite rejection.
- `tests/function.test.ts` — parser precedence/associativity/unary minus, whitelist, code rejection, NaN handling; quadratic roots/vertex/integral, cubic roots and turning points, sine/exponential, singularity handling, clamping, domain rejection.
- `tests/orbital.test.ts` — circular/escape speeds, circular orbit radius and period, eccentricity, ellipse classification, escape trajectories, energy drift, invalid inputs.
- `tests/gradient.test.ts` — exact first update, convergence, slow rate, overshoot, divergence above η = 2, double-well basin jump, comparison runs, invalid inputs.
- `tests/kmeans.test.ts` — deterministic datasets, nearest-centroid assignment, WCSS, convergence, centroids equal assigned-point means, WCSS monotonicity, k-means++ seeds, parameter rejection.
- `tests/validation.test.ts` — registry defaults, every preset, every compare-B pair, Zod validation, numeric coercion, AI-value sanitisation and caveats, select labels, cross-field rules, integer constraints.
- `tests/demoAi.test.ts` — all six example prompts, explicit numeric extraction, out-of-range repair caveats, beats/destructive/custom function handling, honest unsupported results, unknown AI id guard, parameter sanitisation, Copilot grounding (measurements, prediction vs default, quiz/misconceptions/real-world).

---

## Security and privacy

- API keys exist only in server environment variables; the frontend never imports them and never calls TokenRouter directly.
- AI JSON request bodies are limited to 768 KB. CORS, queue and per-IP request limits protect the server; unauthenticated public deployment requires additional access controls.
- AI output is untrusted data: JSON parsed, Zod-validated, registry-checked; never executed.
- User functions pass through the whitelist parser; no `eval` or `Function`; KaTeX runs with `trust: false`; no unsafe raw HTML rendering of user or model text.
- Textbook image previews are local only; image bytes never leave the browser.
- Saved experiments and recent generations live in `localStorage` in the user’s browser. No account, database or analytics.
- Server error logs omit prompts, API keys and image bytes.
- Security headers: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`; `x-powered-by` disabled.

---

## Competition demonstration guide

Open **`/demo`** or the **Competition Demo** navigation item.

### Demo 1 — Physics (≈ 40 s)

**Pendulum: Earth vs Moon.** A 2.0 m pendulum released from 15° is compared on Earth (`g = 9.81 m/s²`) and the Moon (`g = 1.62 m/s²`) with one synchronised clock.

Point out:
- The lunar pendulum visibly lags; the Earth side completes more swings in the same simulation seconds.
- The measured period ratio is about **√(9.81 / 1.62) ≈ 2.46**, not 6.
- Both runs use the same nonlinear RK4 engine; only gravity changed.

### Demo 2 — Mathematics (≈ 40 s)

**A matrix that bends the grid.** Loads the area-preserving shear `[[1, 1], [0, 1]]`.

Point out:
- The cyan and violet arrows are the columns of the matrix: images of e₁ and e₂.
- `det M = 1.000`, so the transformed unit square keeps its area while its shape changes.
- Edit a field: the grid, basis arrows, determinant and eigenvalues recompute immediately, with no AI involved.
- Change `b` to 0 to remove the shear; explore the Rotation 30° preset to show complex eigenvalues and no real eigenvector lines.

### Demo 3 — Artificial Intelligence (≈ 40 s)

**Gradient descent: stable vs overshoot.** Compares `η = 0.30` and `η = 1.20` from `x₀ = −1` on `f(x) = ½(x − 1)² + 0.25`.

Point out:
- Both sides use the actual update `x ← x − η f′(x)` with `f′(x) = x − 1`; progress is normalised so convergence behaviour lines up.
- The stable side glides monotonically to `x = 1`; the overshooting side alternates: `1.40 → 0.92 → 1.016 …` yet still converges because `1 < η < 2`.
- Put the right side to `η = 2.10` and restart: it now diverges. The stability limit is set by curvature.
- Optional extension: switch both sides to the Double well and show `η = 0.20` settling at −1 while `η = 0.80` from −1.6 jumps to +1.

### Guided tour

“Start guided tour” opens Demo 1 and shows a slim bar at the top of every page with **Next: Mathematics**, then **Next: Artificial Intelligence**, then **Finish tour**, ending with a completion banner on `/demo`.

### Architecture talking point

“The language model is a planner and an explainer, never the calculator.” Walk through the six boxes on `/demo`: prompt → server planner → registry guard + Zod → deterministic engine → Canvas/charts/measurements → grounded Copilot. Mention that with no API key, every simulation and comparison still works in labelled Demo Mode.

---

## Completed features

- Responsive dark scientific interface with custom design tokens, glass panels, scientific grid canvases, KaTeX equations, Framer Motion entrances, reduced-motion support.
- Seven simulation engines with parameter metadata, presets, Zod validation, computation, measurements, graphs, assumptions, formulas, misconceptions, real-world applications, prediction questions and challenges.
- Canvas renderers for all seven labs with DPR-aware sizing, ResizeObserver, cleanup on unmount, and textual ARIA descriptions.
- Play/pause, restart, 0.5×–2× speed, progress, fullscreen, collapsible panels, mobile stacked layout; static labs update instantly.
- K-means step mode (previous/next frame, frame counter, exit).
- Live measurement cards and Recharts line charts with legends, tooltips, reference markers and outlier clipping.
- Deterministic comparison summaries for every laboratory.
- AI Studio with prompt, subject, difficulty, example prompts, local image preview, loading/error/retry, proposal panel, recent generations.
- Typed description of textbook diagrams with the same validated proposal and confirm-to-launch workflow.
- Copilot quick actions, free-text input, follow-ups, retry, stale-context warning, uncertainty notes, per-reply mode badge, clear conversation.
- Learning cycle with five stages, prediction lock, actual measurements, comparison, explanation, formulas, challenge, misconception and reflection.
- My Experiments with rename, duplicate, delete, reopen, JSON/CSV export.
- Guided competition demo tour and Demo page.
- Offline Demo Mode everywhere; clear mode labelling.
- Server: rate limit, body limits, validation, secure headers, static serving, safe errors and no provider fallback.
- Automated checks: `npm test`, `npm run typecheck`, `npm run build`, and `npm audit`.

## Known limitations

- Computer Science and Chemistry have no implemented simulations yet; they are shown only as roadmap categories.
- Gradient descent is 1D with two analytic losses; it is not a neural-network trainer.
- K-means uses synthetic 2D data, Euclidean distance, user-chosen k and no automatic k selection or silhouette score.
- Orbital mechanics is a two-body point-mass model without drag, oblateness, third bodies, surface collision or relativity.
- Wave interference covers two co-propagating travelling waves in one non-dispersive medium; standing waves in a cavity and 2D diffraction are not simulated.
- Function Explorer differentiates numerically and may be inaccurate at genuine singularities. The custom parser requires explicit multiplication in the editor (the offline planner normalises forms such as `4x` before validating).
- Matrix lab is limited to real 2×2 matrices; complex eigenvectors are not drawn as real directions.
- Live AI depends on a configured TokenRouter key, free-model availability and free-tier quotas. No paid model or provider fallback is configured.
- Saved experiments live in this browser’s localStorage only; no sync across devices.
- Accessibility features (labels, keyboard range inputs, focus styles, reduced motion, shape + colour encodings) are implemented but have not been formally audited with assistive-technology users.
- Recharts, KaTeX and animation libraries account for much of the JavaScript payload.
- The selected model does not support direct image analysis. For multiple API instances, use a shared rate limit and authentication at the gateway; in-process limits are not distributed.

---

## Deployment notes

1. Configure the server `.env`, including the TokenRouter credential and production `CORS_ORIGIN`.
2. `npm ci && npm run build`.
3. `npm start` — Express serves `dist/` and `/api` on the configured port. Place it behind HTTPS and an authenticated reverse proxy for public deployments. Disable SSE buffering and allow at least `AI_TIMEOUT_MS` for upstream requests.
4. For static-only hosting of the frontend, the browser falls back to in-browser Demo Mode when `/api` is unavailable, but Live AI requires the Node server.
5. Local storage is per-browser; clearing site data removes saved experiments.

Built with React 18, TypeScript, Tailwind CSS, HTML Canvas, Recharts, KaTeX, Lucide icons, Framer Motion, Zod, Express, Vite and Vitest. TokenRouter is optional and configured entirely server-side.