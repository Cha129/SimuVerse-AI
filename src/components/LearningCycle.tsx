import { useMemo } from 'react';
import type { NotebookProgress } from '../lib/notebook';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Eye,
  FlaskConical,
  Lightbulb,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { SimulationResult } from '../simulations/types';
import type { RegisteredSimulation } from '../simulations/registry';
import { cn } from '../lib/format';
import { MathText } from './MathText';

interface StageDef {
  id: string;
  label: string;
  icon: typeof Lightbulb;
  hint: string;
}

const STAGES: StageDef[] = [
  { id: 'predict', label: 'Predict', icon: Lightbulb, hint: 'Commit to a guess' },
  { id: 'experiment', label: 'Experiment', icon: FlaskConical, hint: 'Change one thing at a time' },
  { id: 'observe', label: 'Observe', icon: Eye, hint: 'Read the real measurements' },
  { id: 'explain', label: 'Explain', icon: BookOpen, hint: 'Compare and connect to theory' },
  { id: 'reflect', label: 'Reflect', icon: Sparkles, hint: 'Transfer the idea' },
];

export interface LearningCycleProps {
  meta: RegisteredSimulation;
  result: SimulationResult;
  learningObjectives: string[];
  predictionQuestion: string;
  challenge?: string;
  /** Called when the learner locks a prediction and begins the experiment, and on Run again. */
  onRun: () => void;
  progress: NotebookProgress;
  onProgress: (progress: NotebookProgress) => void;
  onRepeat: () => void;
}

export function LearningCycle({ meta, result, learningObjectives, predictionQuestion, challenge, onRun, progress, onProgress, onRepeat }: LearningCycleProps) {
  const { stage, unlocked, prediction, observation, reflection, completed } = progress;
  const update = (patch: Partial<NotebookProgress>) => onProgress({ ...progress, ...patch });
  const actualSummary = useMemo(
    () => result.measurements.slice(0, 4).map((m) => `${m.label}: ${m.value}${m.unit ? ' ' + m.unit : ''}`).join(' · '),
    [result],
  );
  const reflectChallenge = challenge ?? meta.learning.challenge;

  const goTo = (next: number) => {
    if (next > unlocked) return;
    update({ stage: next });
  };
  const advance = (next: number) => {
    update({ unlocked: Math.max(unlocked, next), stage: next });
  };
  const lockPredictionAndRun = () => {
    if (prediction.trim().length < 3) return;
    if (unlocked === 0) onRun();
    advance(1);
  };

  return (
    <section className="panel overflow-hidden" aria-labelledby="learning-cycle-title">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-5 py-4 sm:px-6">
        <div>
          <p className="eyebrow">Learning cycle</p>
          <h2 id="learning-cycle-title" className="mt-1 font-display text-lg font-semibold text-ink">
            Predict → Experiment → Observe → Explain → Reflect
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
            A five-stage routine that turns every simulation into an inquiry. You will commit to a prediction before testing it, then compare it with the engine’s actual computed measurements.
          </p>
        </div>
        {completed ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 py-1 text-xs font-semibold text-success">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Cycle complete
          </span>
        ) : (
          <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 font-mono text-[10.5px] text-muted">
            Stage {stage + 1} of 5
          </span>
        )}
      </div>

      <div className="border-b border-white/[0.06] px-3 py-3 sm:px-6">
        <ol className="flex min-w-max items-center gap-1 overflow-x-auto pb-1 sm:min-w-0" aria-label="Learning cycle stages">
          {STAGES.map((s, index) => {
            const Icon = s.icon;
            const isCurrent = index === stage;
            const isDone = index < stage || (index === 4 && completed);
            const canVisit = index <= unlocked;
            return (
              <li key={s.id} className="flex flex-1 items-center gap-1">
                <button
                  type="button"
                  onClick={() => goTo(index)}
                  disabled={!canVisit}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={cn(
                    'flex min-w-[112px] flex-1 items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors',
                    isCurrent
                      ? 'border-accent/45 bg-accent/[0.09]'
                      : canVisit
                        ? 'border-white/[0.07] bg-white/[0.02] hover:border-white/15'
                        : 'cursor-not-allowed border-transparent bg-transparent opacity-50',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-[11px] font-semibold',
                      isDone
                        ? 'border-success/35 bg-success/15 text-success'
                        : isCurrent
                          ? 'border-accent/40 bg-accent/15 text-accent'
                          : 'border-white/10 bg-white/[0.03] text-muted',
                    )}
                  >
                    {isDone ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
                  </span>
                  <span className="min-w-0">
                    <span className={cn('block text-[11.5px] font-semibold leading-tight', isCurrent ? 'text-ink' : 'text-slate-300')}>{s.label}</span>
                    <span className="mt-0.5 hidden text-[9.5px] leading-tight text-muted/70 lg:block">{s.hint}</span>
                  </span>
                </button>
                {index < STAGES.length - 1 ? <span className={cn('h-px w-3 shrink-0', index < unlocked ? 'bg-accent/40' : 'bg-white/10')} aria-hidden="true" /> : null}
              </li>
            );
          })}
        </ol>
      </div>

      <div className="px-5 py-5 sm:px-6">
        {stage === 0 ? (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
            <div>
              <h3 className="font-display text-base font-semibold text-ink">Before you touch a slider: what do you think will happen?</h3>
              <p className="mt-2 rounded-xl border border-violet/20 bg-violet/[0.07] px-3.5 py-3 text-sm leading-relaxed text-slate-200">{predictionQuestion}</p>
              <label htmlFor="lc-prediction" className="mt-4 mb-1.5 block text-xs font-medium text-slate-300">
                Your prediction — a sentence with a direction and, if you can, a reason
              </label>
              <textarea
                id="lc-prediction"
                className="field min-h-[92px] resize-y text-[13px] leading-relaxed"
                placeholder="I predict that… because…"
                maxLength={1200}
                value={prediction}
                readOnly={unlocked > 0}
                onChange={(e) => update({ prediction: e.target.value })}
              />
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button type="button" className="btn-primary" onClick={lockPredictionAndRun} disabled={prediction.trim().length < 3}>
                  {unlocked > 0 ? 'Return to experiment' : 'Lock prediction & run experiment'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="text-[11px] text-muted">Your prediction stays visible in the Explain stage for comparison.</span>
              </div>
            </div>
            <aside className="glass-soft p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted/70">What you are trying to learn</p>
              <ul className="mt-2.5 space-y-2">
                {learningObjectives.slice(0, 4).map((objective) => (
                  <li key={objective} className="flex gap-2 text-xs leading-relaxed text-slate-300">
                    <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                    <span>{objective}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 border-t border-white/[0.06] pt-3 text-[11px] leading-relaxed text-muted">
                The simulation does not grade your prediction. Its job is to give you trustworthy measurements to compare against it.
              </p>
            </aside>
          </div>
        ) : null}

        {stage === 1 ? (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
            <div>
              <h3 className="font-display text-base font-semibold text-ink">Run the experiment and change one variable at a time.</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Your prediction is locked in. Use the controls to test it: change one parameter, let the animation run, and watch which measurements respond. If the simulation is paused, press Play or Restart in the stage toolbar above.
              </p>
              <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-300">
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-accent/30 bg-accent/10 font-mono text-[10px] text-accent">1</span>
                  <span>Find the parameter that your prediction is about. Note its starting value.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-accent/30 bg-accent/10 font-mono text-[10px] text-accent">2</span>
                  <span>Change only that parameter — or load one of the presets — and let the run complete.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-accent/30 bg-accent/10 font-mono text-[10px] text-accent">3</span>
                  <span>Read the live measurements and graphs, not just the moving picture.</span>
                </li>
              </ol>
              <div className="mt-5 flex flex-wrap gap-2">
                <button type="button" className="btn-secondary" onClick={() => goTo(0)}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Revisit prediction
                </button>
                <button type="button" className="btn-primary" onClick={() => advance(2)}>
                  Collect observations
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <aside className="glass-soft p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-violet">Your locked prediction</p>
              <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-slate-200">{prediction}</p>
              <p className="mt-4 border-t border-white/[0.06] pt-3 text-[11px] leading-relaxed text-muted">
                Tip: a good test changes one thing. If you change two parameters together, you will not know which one caused the difference.
              </p>
            </aside>
          </div>
        ) : null}

        {stage === 2 ? (
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-ink">Observe: these are the engine’s actual computed measurements.</h3>
                <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-300">
                  They update with the controls, so they reflect the current settings. Read every value and unit before writing anything.
                </p>
              </div>
              <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 font-mono text-[10.5px] text-muted">Live from the mathematical engine</span>
            </div>
            <dl className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {result.measurements.map((m) => (
                <div key={m.label} className="glass-soft px-3.5 py-3">
                  <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-muted/80">{m.label}</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-ink">
                    {m.value}
                    {m.unit ? <span className="ml-1.5 text-[11px] font-normal text-muted">{m.unit}</span> : null}
                  </dd>
                  {m.hint ? <p className="mt-1 text-[10.5px] leading-snug text-muted/70">{m.hint}</p> : null}
                </div>
              ))}
            </dl>
            <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
              <div>
                <label htmlFor="lc-observation" className="mb-1.5 block text-xs font-medium text-slate-300">
                  What did you observe? Quote at least one measured value or describe the shape of a graph.
                </label>
                <textarea
                  id="lc-observation"
                  className="field min-h-[86px] resize-y text-[13px] leading-relaxed"
                  placeholder="The measured value of … changed from … to … when I …"
                  maxLength={1200}
                  value={observation}
                  onChange={(e) => update({ observation: e.target.value })}
                />
              </div>
              <div className="flex flex-col justify-between gap-3">
                <p className="text-[11px] leading-relaxed text-muted">
                  Observation is not yet explanation. First record <em>what</em> happened; the next stage asks <em>why</em> and compares it with your prediction.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn-secondary" onClick={() => goTo(1)}>
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Keep experimenting
                  </button>
                  <button type="button" className="btn-primary" onClick={() => advance(3)} disabled={observation.trim().length < 3}>
                    Explain my result
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {stage === 3 ? (
          <div>
            <h3 className="font-display text-base font-semibold text-ink">Explain: put your prediction beside the measured result.</h3>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="glass-soft p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-violet">What you predicted</p>
                <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-slate-200">{prediction}</p>
              </div>
              <div className="glass-soft p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-accent">What actually happened</p>
                <p className="mt-2 text-[13px] leading-relaxed text-slate-200">{actualSummary}</p>
                <p className="mt-2 text-[11px] leading-relaxed text-muted">Observation noted: {observation}</p>
              </div>
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted/70">The scientific explanation</p>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{meta.learning.overview}</p>
                <div className="mt-3 rounded-xl border border-accent/20 bg-accent/[0.05] px-3.5 py-3 text-[13px] leading-relaxed text-slate-200">
                  <span className="font-semibold text-accent">This run: </span>
                  {result.summary}
                </div>
                <label className="mt-3 block text-xs text-slate-300">
                  Your evaluation of the hypothesis
                  <select className="field mt-1" value={progress.evaluation} onChange={(e) => update({ evaluation: e.target.value as NotebookProgress['evaluation'] })}>
                    <option value="">Not evaluated</option>
                    <option value="supported">Supported by these results</option>
                    <option value="not-supported">Not supported by these results</option>
                    <option value="inconclusive">Inconclusive</option>
                  </select>
                </label>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className="btn-secondary" onClick={() => goTo(2)}>
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back to observations
                  </button>
                  <button type="button" className="btn-primary" onClick={() => advance(4)}>
                    Continue to reflect
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <aside className="glass-soft p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted/70">Equations behind the result</p>
                <div className="mt-2 space-y-3">
                  {meta.learning.formulas.slice(0, 2).map((formula) => (
                    <div key={formula.label}>
                      <p className="text-[11px] font-semibold text-slate-200">{formula.label}</p>
                      <div className="mt-1 overflow-x-auto rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2 text-cyan-100">
                        <MathText latex={formula.latex} display />
                      </div>
                      {formula.note ? <p className="mt-1 text-[10.5px] leading-snug text-muted/80">{formula.note}</p> : null}
                    </div>
                  ))}
                </div>
              </aside>
            </div>
          </div>
        ) : null}

        {stage === 4 ? (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            <div>
              <h3 className="font-display text-base font-semibold text-ink">Reflect: transfer the idea to a new question.</h3>
              <div className="mt-3 rounded-xl border border-violet/25 bg-violet/[0.07] px-4 py-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-violet">Follow-up challenge</p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-200">{reflectChallenge}</p>
              </div>
              <label className="mt-3 block text-xs text-slate-300">
                Follow-up challenge outcome (optional)
                <textarea className="field mt-1 min-h-[64px]" maxLength={2000} value={progress.challengeOutcome} onChange={(e) => update({ challengeOutcome: e.target.value })} />
              </label>
              <label htmlFor="lc-reflection" className="mt-4 mb-1.5 block text-xs font-medium text-slate-300">
                Your reflection — what surprised you, what you would test next, and why
              </label>
              <textarea
                id="lc-reflection"
                className="field min-h-[92px] resize-y text-[13px] leading-relaxed"
                placeholder="One thing I would now predict differently is… because…"
                maxLength={1200}
                value={reflection}
                onChange={(e) => update({ reflection: e.target.value, completed: completed && e.target.value.trim().length >= 3 })}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={reflection.trim().length < 3}
                  onClick={() => update({ completed: true })}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Save reflection &amp; finish
                </button>
                <button type="button" className="btn-secondary" onClick={onRepeat}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Run again with a new prediction
                </button>
                {completed ? (
                  <span className="inline-flex items-center gap-1.5 self-center text-xs font-medium text-success">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Reflection complete
                  </span>
                ) : null}
              </div>
              {completed ? (
                <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
                  Your reflection is kept in your local notebook. Test the follow-up challenge to see whether a new prediction holds.
                </p>
              ) : null}
            </div>
            <aside className="glass-soft p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-warning">A common trap to avoid</p>
              <p className="mt-2 text-[13px] font-medium leading-snug text-slate-100">{meta.learning.misconceptions[0].myth}</p>
              <p className="mt-2 text-xs leading-relaxed text-muted">{meta.learning.misconceptions[0].truth}</p>
              <p className="mt-4 border-t border-white/[0.06] pt-3 text-[11px] leading-relaxed text-muted">
                If your prediction and the measurement disagreed, that is useful data — not a failure. Identify which assumption or quantity you misjudged, then run again.
              </p>
            </aside>
          </div>
        ) : null}
      </div>
    </section>
  );
}
