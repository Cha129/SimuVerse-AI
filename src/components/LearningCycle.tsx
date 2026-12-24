import { useMemo, useState } from 'react';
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
}

export function LearningCycle({ meta, result, learningObjectives, predictionQuestion, challenge, onRun }: LearningCycleProps) {
  const [stage, setStage] = useState(0);
  const [unlocked, setUnlocked] = useState(0);
  const [prediction, setPrediction] = useState('');
  const [observation, setObservation] = useState('');
  const [reflection, setReflection] = useState('');
  const [completed, setCompleted] = useState(false);
  const actualSummary = useMemo(
    () => result.measurements.slice(0, 4).map((m) => `${m.label}: ${m.value}${m.unit ? ' ' + m.unit : ''}`).join(' · '),
    [result],
  );
  const reflectChallenge = challenge ?? meta.learning.challenge;

  const goTo = (next: number) => {
    if (next > unlocked) return;
    setStage(next);
  };
  const advance = (next: number) => {
    setUnlocked((u) => Math.max(u, next));
    setStage(next);
  };
  const lockPredictionAndRun = () => {
    if (prediction.trim().length < 3) return;
    onRun();
    advance(1);
  };
  const startOver = () => {
    setStage(0);
    setUnlocked(0);
    setPrediction('');
    setObservation('');
    setReflection('');
    setCompleted(false);
  };
  const repeatExperiment = () => {
    startOver();
    onRun();
  };

  return (
    <section className="panel overflow-hidden" aria-labelledby="learning-cycle-title">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[color:rgb(var(--ui-line)/0.54)] px-5 py-4 sm:px-6">
        <div>
          <p className="eyebrow">Learning cycle</p>
          <h2 id="learning-cycle-title" className="mt-1 font-display text-lg font-semibold text-[color:rgb(var(--ui-ink))]">
            Predict → Experiment → Observe → Explain → Reflect
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[color:rgb(var(--ui-muted))]">
            A five-stage routine that turns every simulation into an inquiry. You will commit to a prediction before testing it, then compare it with the engine’s actual computed measurements.
          </p>
        </div>
        {completed ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:rgb(var(--ui-success)/0.3)] bg-[color:rgb(var(--ui-success)/0.1)] px-3 py-1 text-xs font-semibold text-[color:rgb(var(--ui-success))]">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Cycle complete
          </span>
        ) : (
          <span className="rounded-full border border-[color:rgb(var(--ui-line)/0.9)] bg-[color:rgb(var(--ui-ink)/0.03)] px-3 py-1 font-mono text-xs text-[color:rgb(var(--ui-muted))]">
            Stage {stage + 1} of 5
          </span>
        )}
      </div>

      <div className="border-b border-[color:rgb(var(--ui-line)/0.54)] px-3 py-3 sm:px-6">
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
                      ? 'border-[color:rgb(var(--ui-accent)/0.45)] bg-[color:rgb(var(--ui-accent)/0.09)]'
                      : canVisit
                        ? 'border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-ink)/0.02)] hover:border-[color:rgb(var(--ui-line))]'
                        : 'cursor-not-allowed border-transparent bg-transparent opacity-50',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold',
                      isDone
                        ? 'border-[color:rgb(var(--ui-success)/0.35)] bg-[color:rgb(var(--ui-success)/0.15)] text-[color:rgb(var(--ui-success))]'
                        : isCurrent
                          ? 'border-[color:rgb(var(--ui-accent)/0.4)] bg-[color:rgb(var(--ui-accent)/0.15)] text-[color:rgb(var(--ui-accent))]'
                          : 'border-[color:rgb(var(--ui-line)/0.9)] bg-[color:rgb(var(--ui-ink)/0.03)] text-[color:rgb(var(--ui-muted))]',
                    )}
                  >
                    {isDone ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
                  </span>
                  <span className="min-w-0">
                    <span className={cn('block text-[13px] font-semibold leading-tight', isCurrent ? 'text-[color:rgb(var(--ui-ink))]' : 'text-[color:rgb(var(--ui-copy))]')}>{s.label}</span>
                    <span className="mt-0.5 hidden text-xs leading-tight text-[color:rgb(var(--ui-muted)/0.88)] lg:block">{s.hint}</span>
                  </span>
                </button>
                {index < STAGES.length - 1 ? <span className={cn('h-px w-3 shrink-0', index < unlocked ? 'bg-[color:rgb(var(--ui-accent)/0.4)]' : 'bg-[color:rgb(var(--ui-ink)/0.1)]')} aria-hidden="true" /> : null}
              </li>
            );
          })}
        </ol>
      </div>

      <div className="px-5 py-5 sm:px-6">
        {stage === 0 ? (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
            <div>
              <h3 className="font-display text-base font-semibold text-[color:rgb(var(--ui-ink))]">Before you touch a slider: what do you think will happen?</h3>
              <p className="mt-2 rounded-xl border border-[color:rgb(var(--ui-accent)/0.2)] bg-[color:rgb(var(--ui-accent)/0.07)] px-3.5 py-3 text-sm leading-relaxed text-[color:rgb(var(--ui-copy))]">{predictionQuestion}</p>
              <label htmlFor="lc-prediction" className="mt-4 mb-1.5 block text-xs font-medium text-[color:rgb(var(--ui-copy))]">
                Your prediction — a sentence with a direction and, if you can, a reason
              </label>
              <textarea
                id="lc-prediction"
                className="field min-h-[92px] resize-y text-[13px] leading-relaxed"
                placeholder="I predict that… because…"
                maxLength={1200}
                value={prediction}
                onChange={(e) => setPrediction(e.target.value)}
              />
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button type="button" className="btn-primary" onClick={lockPredictionAndRun} disabled={prediction.trim().length < 3}>
                  Lock prediction &amp; run experiment
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="text-xs text-[color:rgb(var(--ui-muted))]">Your prediction stays visible in the Explain stage for comparison.</span>
              </div>
            </div>
            <aside className="glass-soft p-4">
              <p className="text-xs font-semibold text-[color:rgb(var(--ui-muted)/0.88)]">What you are trying to learn</p>
              <ul className="mt-2.5 space-y-2">
                {learningObjectives.slice(0, 4).map((objective) => (
                  <li key={objective} className="flex gap-2 text-xs leading-relaxed text-[color:rgb(var(--ui-copy))]">
                    <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[color:rgb(var(--ui-accent))]" aria-hidden="true" />
                    <span>{objective}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 border-t border-[color:rgb(var(--ui-line)/0.54)] pt-3 text-xs leading-relaxed text-[color:rgb(var(--ui-muted))]">
                The simulation does not grade your prediction. Its job is to give you trustworthy measurements to compare against it.
              </p>
            </aside>
          </div>
        ) : null}

        {stage === 1 ? (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
            <div>
              <h3 className="font-display text-base font-semibold text-[color:rgb(var(--ui-ink))]">Run the experiment and change one variable at a time.</h3>
              <p className="mt-2 text-sm leading-relaxed text-[color:rgb(var(--ui-copy))]">
                Your prediction is locked in. Use the controls to test it: change one parameter, let the animation run, and watch which measurements respond. If the simulation is paused, press Play or Restart in the stage toolbar above.
              </p>
              <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[color:rgb(var(--ui-copy))]">
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[color:rgb(var(--ui-accent)/0.3)] bg-[color:rgb(var(--ui-accent)/0.1)] font-mono text-xs text-[color:rgb(var(--ui-accent))]">1</span>
                  <span>Find the parameter that your prediction is about. Note its starting value.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[color:rgb(var(--ui-accent)/0.3)] bg-[color:rgb(var(--ui-accent)/0.1)] font-mono text-xs text-[color:rgb(var(--ui-accent))]">2</span>
                  <span>Change only that parameter — or load one of the presets — and let the run complete.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[color:rgb(var(--ui-accent)/0.3)] bg-[color:rgb(var(--ui-accent)/0.1)] font-mono text-xs text-[color:rgb(var(--ui-accent))]">3</span>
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
              <p className="text-xs font-semibold text-[color:rgb(var(--ui-accent))]">Your locked prediction</p>
              <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-[color:rgb(var(--ui-copy))]">{prediction}</p>
              <p className="mt-4 border-t border-[color:rgb(var(--ui-line)/0.54)] pt-3 text-xs leading-relaxed text-[color:rgb(var(--ui-muted))]">
                Tip: a good test changes one thing. If you change two parameters together, you will not know which one caused the difference.
              </p>
            </aside>
          </div>
        ) : null}

        {stage === 2 ? (
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-[color:rgb(var(--ui-ink))]">Observe: these are the engine’s actual computed measurements.</h3>
                <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[color:rgb(var(--ui-copy))]">
                  They update with the controls, so they reflect the current settings. Read every value and unit before writing anything.
                </p>
              </div>
              <span className="rounded-full border border-[color:rgb(var(--ui-line)/0.9)] bg-[color:rgb(var(--ui-ink)/0.03)] px-3 py-1 font-mono text-xs text-[color:rgb(var(--ui-muted))]">Live from the mathematical engine</span>
            </div>
            <dl className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {result.measurements.map((m) => (
                <div key={m.label} className="glass-soft px-3.5 py-3">
                  <dt className="text-xs font-semibold text-[color:rgb(var(--ui-muted)/0.88)]">{m.label}</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-[color:rgb(var(--ui-ink))]">
                    {m.value}
                    {m.unit ? <span className="ml-1.5 text-xs font-normal text-[color:rgb(var(--ui-muted))]">{m.unit}</span> : null}
                  </dd>
                  {m.hint ? <p className="mt-1 text-xs leading-snug text-[color:rgb(var(--ui-muted)/0.88)]">{m.hint}</p> : null}
                </div>
              ))}
            </dl>
            <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
              <div>
                <label htmlFor="lc-observation" className="mb-1.5 block text-xs font-medium text-[color:rgb(var(--ui-copy))]">
                  What did you observe? Quote at least one measured value or describe the shape of a graph.
                </label>
                <textarea
                  id="lc-observation"
                  className="field min-h-[86px] resize-y text-[13px] leading-relaxed"
                  placeholder="The measured value of … changed from … to … when I …"
                  maxLength={1200}
                  value={observation}
                  onChange={(e) => setObservation(e.target.value)}
                />
              </div>
              <div className="flex flex-col justify-between gap-3">
                <p className="text-xs leading-relaxed text-[color:rgb(var(--ui-muted))]">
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
            <h3 className="font-display text-base font-semibold text-[color:rgb(var(--ui-ink))]">Explain: put your prediction beside the measured result.</h3>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="glass-soft p-4">
                <p className="text-xs font-semibold text-[color:rgb(var(--ui-accent))]">What you predicted</p>
                <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-[color:rgb(var(--ui-copy))]">{prediction}</p>
              </div>
              <div className="glass-soft p-4">
                <p className="text-xs font-semibold text-[color:rgb(var(--ui-accent))]">What actually happened</p>
                <p className="mt-2 text-[13px] leading-relaxed text-[color:rgb(var(--ui-copy))]">{actualSummary}</p>
                <p className="mt-2 text-xs leading-relaxed text-[color:rgb(var(--ui-muted))]">Observation noted: {observation}</p>
              </div>
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
              <div>
                <p className="text-xs font-semibold text-[color:rgb(var(--ui-muted)/0.88)]">The scientific explanation</p>
                <p className="mt-2 text-sm leading-relaxed text-[color:rgb(var(--ui-copy))]">{meta.learning.overview}</p>
                <div className="mt-3 rounded-xl border border-[color:rgb(var(--ui-accent)/0.2)] bg-[color:rgb(var(--ui-accent)/0.05)] px-3.5 py-3 text-[13px] leading-relaxed text-[color:rgb(var(--ui-copy))]">
                  <span className="font-semibold text-[color:rgb(var(--ui-accent))]">This run: </span>
                  {result.summary}
                </div>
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
                <p className="text-xs font-semibold text-[color:rgb(var(--ui-muted)/0.88)]">Equations behind the result</p>
                <div className="mt-2 space-y-3">
                  {meta.learning.formulas.slice(0, 2).map((formula) => (
                    <div key={formula.label}>
                      <p className="text-xs font-semibold text-[color:rgb(var(--ui-copy))]">{formula.label}</p>
                      <div className="mt-1 overflow-x-auto rounded-lg border border-[color:rgb(var(--ui-line)/0.54)] bg-black/20 px-3 py-2 text-[color:rgb(var(--ui-accent))]">
                        <MathText latex={formula.latex} display />
                      </div>
                      {formula.note ? <p className="mt-1 text-xs leading-snug text-[color:rgb(var(--ui-muted)/0.88)]">{formula.note}</p> : null}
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
              <h3 className="font-display text-base font-semibold text-[color:rgb(var(--ui-ink))]">Reflect: transfer the idea to a new question.</h3>
              <div className="mt-3 rounded-xl border border-[color:rgb(var(--ui-accent)/0.25)] bg-[color:rgb(var(--ui-accent)/0.07)] px-4 py-3.5">
                <p className="text-xs font-semibold text-[color:rgb(var(--ui-accent))]">Follow-up challenge</p>
                <p className="mt-1.5 text-sm leading-relaxed text-[color:rgb(var(--ui-copy))]">{reflectChallenge}</p>
              </div>
              <label htmlFor="lc-reflection" className="mt-4 mb-1.5 block text-xs font-medium text-[color:rgb(var(--ui-copy))]">
                Your reflection — what surprised you, what you would test next, and why
              </label>
              <textarea
                id="lc-reflection"
                className="field min-h-[92px] resize-y text-[13px] leading-relaxed"
                placeholder="One thing I would now predict differently is… because…"
                maxLength={1200}
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={reflection.trim().length < 3}
                  onClick={() => setCompleted(true)}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Save reflection &amp; finish
                </button>
                <button type="button" className="btn-secondary" onClick={repeatExperiment}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Run again with a new prediction
                </button>
                {completed ? (
                  <span className="inline-flex items-center gap-1.5 self-center text-xs font-medium text-[color:rgb(var(--ui-success))]">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Reflection recorded for this session
                  </span>
                ) : null}
              </div>
              {completed ? (
                <p className="mt-3 text-[13px] leading-relaxed text-[color:rgb(var(--ui-muted))]">
                  Your reflection is kept only in this browser tab’s session; SimuVerse AI does not send it to a server. {reflection.trim() ? 'A good next step is to test the follow-up challenge and see whether your new prediction holds.' : ''}
                </p>
              ) : null}
            </div>
            <aside className="glass-soft p-4">
              <p className="text-xs font-semibold text-[color:rgb(var(--ui-warn))]">A common trap to avoid</p>
              <p className="mt-2 text-[13px] font-medium leading-snug text-[color:rgb(var(--ui-copy))]">{meta.learning.misconceptions[0].myth}</p>
              <p className="mt-2 text-xs leading-relaxed text-[color:rgb(var(--ui-muted))]">{meta.learning.misconceptions[0].truth}</p>
              <p className="mt-4 border-t border-[color:rgb(var(--ui-line)/0.54)] pt-3 text-xs leading-relaxed text-[color:rgb(var(--ui-muted))]">
                If your prediction and the measurement disagreed, that is useful data — not a failure. Identify which assumption or quantity you misjudged, then run again.
              </p>
            </aside>
          </div>
        ) : null}
      </div>
    </section>
  );
}
