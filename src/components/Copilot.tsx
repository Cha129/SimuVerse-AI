import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Bot,
  BookOpen,
  ChevronRight,
  CircleAlert,
  Compass,
  GraduationCap,
  Layers,
  Lightbulb,
  LineChart,
  LoaderCircle,
  RotateCcw,
  Send,
  Sigma,
  Sparkles,
  TriangleAlert,
  WifiOff,
} from 'lucide-react';
import type { CopilotReply, Difficulty, ParameterValues, SimulationResult } from '../simulations/types';
import type { RegisteredSimulation } from '../simulations/registry';
import { ApiError, requestCopilot } from '../lib/api';
import { useAiStatus } from '../lib/aiStatus';
import { RichText } from './MathText';
import { cn, formatDateTime } from '../lib/format';

interface QuickAction {
  label: string;
  action: string;
  icon: typeof BookOpen;
  prompt: string;
}

const QUICK_ACTIONS: QuickAction[] = [
  { label: 'Explain this experiment', action: 'explain', icon: BookOpen, prompt: 'Explain this experiment.' },
  { label: 'Explain the mathematics', action: 'math', icon: Sigma, prompt: 'Explain the mathematics behind this experiment.' },
  { label: 'Predict a change', action: 'predict', icon: Lightbulb, prompt: 'Predict what happens when I change a parameter.' },
  { label: 'Interpret the graph', action: 'graph', icon: LineChart, prompt: 'Help me interpret the graphs in this run.' },
  { label: 'Suggest an experiment', action: 'suggest', icon: Compass, prompt: 'Suggest an interesting experiment to try next.' },
  { label: 'Conceptual quiz', action: 'quiz', icon: GraduationCap, prompt: 'Give me a short conceptual quiz on this experiment.' },
  { label: 'Common misconceptions', action: 'misconceptions', icon: TriangleAlert, prompt: 'What are common misconceptions about this topic?' },
  { label: 'Real-world applications', action: 'real-world', icon: Layers, prompt: 'Where is this concept used in the real world?' },
];

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  action?: string;
  followUps?: string[];
  uncertainty?: string;
  mode?: 'live' | 'demo';
  warning?: string;
  contextKey: string;
  createdAt: string;
}

export interface CopilotProps {
  meta: RegisteredSimulation;
  params: ParameterValues;
  result: SimulationResult;
  difficulty: Difficulty;
  learningObjectives: string[];
  predictionQuestion: string;
  className?: string;
  onReflection?: (reply: import('../simulations/types').CopilotReply, question: string, params: ParameterValues, result: SimulationResult, mode: 'live' | 'demo') => void;
}

let messageCounter = 0;
const nextMessageId = () => `msg-${Date.now()}-${messageCounter++}`;

export function Copilot({ meta, params, result, difficulty, learningObjectives, predictionQuestion, className, onReflection }: CopilotProps) {
  const { status } = useAiStatus();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastRequestRef = useRef<{ action?: string; question: string } | null>(null);
  const contextKey = useMemo(() => JSON.stringify(params), [params]);

  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading, scrollToBottom]);

  const hasStaleMessage = messages.some((m) => m.role === 'assistant' && m.contextKey !== contextKey);

  const run = useCallback(
    async (payload: { action?: string; question: string; label?: string }) => {
      if (loading) return;
      const snapshotKey = JSON.stringify(params);
      const userText = payload.label ?? payload.question;
      setError(null);
      lastRequestRef.current = { action: payload.action, question: payload.question };
      setMessages((prev) => [
        ...prev,
        { id: nextMessageId(), role: 'user', text: userText, action: payload.action, contextKey: snapshotKey, createdAt: new Date().toISOString() },
      ]);
      setLoading(true);
      try {
        const res = await requestCopilot({
          meta,
          params: { ...params },
          result,
          question: payload.question,
          action: payload.action,
          difficulty,
        });
        onReflection?.(res.reply, payload.question, params, result, res.mode);
        setMessages((prev) => [
          ...prev,
          {
            id: nextMessageId(),
            role: 'assistant',
            text: res.reply.answer,
            action: payload.action,
            followUps: res.reply.followUpQuestions,
            uncertainty: res.reply.uncertainty,
            mode: res.mode,
            warning: res.warning,
            contextKey: snapshotKey,
            createdAt: new Date().toISOString(),
          },
        ]);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'The Copilot could not produce a reply. Please try again.');
      } finally {
        setLoading(false);
      }
    },
    [difficulty, loading, meta, onReflection, params, result],
  );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const question = input.trim();
    if (!question || loading) return;
    setInput('');
    void run({ question });
  };

  const retry = () => {
    const last = lastRequestRef.current;
    if (!last || loading) return;
    setError(null);
    // Remove the unanswered user message so the retry does not duplicate it.
    setMessages((prev) => {
      const copy = [...prev];
      while (copy.length > 0 && copy[copy.length - 1].role === 'user') copy.pop();
      return copy;
    });
    void run({ question: last.question, action: last.action });
  };

  const clearChat = () => {
    setMessages([]);
    setError(null);
    lastRequestRef.current = null;
  };

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet/15 text-violet">
            <Bot className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-sm font-semibold leading-tight text-ink">AI Copilot</h2>
            <p className="text-[10px] leading-tight text-muted">Grounded in this run</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
              status.mode === 'live'
                ? 'border-success/30 bg-success/10 text-success'
                : 'border-warning/25 bg-warning/10 text-amber-300',
            )}
            title={status.mode === 'live' ? `Live AI via ${status.model}` : status.reason ?? 'Offline Demo Mode'}
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', status.mode === 'live' ? 'bg-success' : 'bg-warning')} aria-hidden="true" />
            {status.mode === 'live' ? 'Live AI' : 'Demo Mode'}
          </span>
          {messages.length > 0 ? (
            <button type="button" className="btn-icon h-7 w-7" onClick={clearChat} aria-label="Clear Copilot conversation" title="Clear conversation">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
        <div className="glass-soft p-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted/70">Experiment objectives</p>
          <ul className="mt-2 space-y-1.5">
            {learningObjectives.slice(0, 3).map((objective) => (
              <li key={objective} className="flex gap-2 text-[11.5px] leading-snug text-slate-300">
                <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                <span>{objective}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 rounded-lg border border-violet/20 bg-violet/[0.07] p-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-violet">Predict first</p>
            <p className="mt-1 text-[11.5px] leading-snug text-slate-200">{predictionQuestion}</p>
          </div>
        </div>

        {hasStaleMessage && !loading ? (
          <div className="flex items-start gap-2 rounded-xl border border-warning/25 bg-warning/[0.07] px-3 py-2 text-[11px] leading-snug text-amber-200">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Parameters changed after the last answer. Replies are tied to the values at the time they were asked — ask again to refresh them.</span>
          </div>
        ) : null}

        {messages.map((message) =>
          message.role === 'user' ? (
            <div key={message.id} className="flex justify-end">
              <div className="max-w-[88%] rounded-2xl rounded-br-md border border-accent/20 bg-accent/[0.08] px-3 py-2 text-[12px] leading-snug text-slate-100">
                {message.text}
              </div>
            </div>
          ) : (
            <article key={message.id} className="rounded-2xl rounded-bl-md border border-white/[0.07] bg-white/[0.03] px-3.5 py-3">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide',
                    message.mode === 'live' ? 'border-success/25 bg-success/10 text-success' : 'border-warning/25 bg-warning/10 text-amber-300',
                  )}
                >
                  {message.mode === 'live' ? <Sparkles className="h-2.5 w-2.5" aria-hidden="true" /> : <WifiOff className="h-2.5 w-2.5" aria-hidden="true" />}
                  {message.mode === 'live' ? 'Live AI' : 'Offline demo guidance'}
                </span>
                <span className="text-[9.5px] text-muted/60">{formatDateTime(message.createdAt)}</span>
              </div>
              {message.warning ? (
                <p className="mb-2 rounded-lg border border-warning/20 bg-warning/[0.06] px-2.5 py-1.5 text-[10.5px] leading-snug text-amber-200/90">{message.warning}</p>
              ) : null}
              <RichText text={message.text} />
              {message.uncertainty ? (
                <p className="mt-2.5 border-t border-white/[0.06] pt-2 text-[11px] leading-snug text-muted">
                  <span className="font-semibold text-slate-300">Uncertainty: </span>
                  {message.uncertainty}
                </p>
              ) : null}
              {message.followUps && message.followUps.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {message.followUps.slice(0, 3).map((question) => (
                    <button
                      key={question}
                      type="button"
                      className="chip max-w-full text-left text-[10.5px]"
                      disabled={loading}
                      onClick={() => void run({ question })}
                    >
                      <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{question}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </article>
          ),
        )}

        {loading ? (
          <div className="flex items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-3 text-[12px] text-muted" role="status">
            <LoaderCircle className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
            {status.mode === 'live' ? 'Reasoning with the verified measurements…' : 'Matching against locally authored guidance…'}
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-rose-400/25 bg-rose-500/[0.08] px-3 py-2.5 text-[11.5px] leading-snug text-rose-200" role="alert">
            <div className="flex items-start gap-2">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p>{error}</p>
                <button type="button" className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-rose-300/25 px-2.5 py-1 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/10" onClick={retry}>
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Retry
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <div className="border-t border-white/[0.06] px-4 pb-4 pt-3">
        <div className="mb-3 grid grid-cols-2 gap-1.5" role="group" aria-label="Copilot quick actions">
          {QUICK_ACTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.action}
                type="button"
                disabled={loading}
                onClick={() => void run({ action: item.action, question: item.prompt, label: item.label })}
                className="flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2 py-1.5 text-left text-[10.5px] font-medium leading-tight text-slate-300 transition-colors hover:border-accent/30 hover:bg-accent/[0.05] hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-accent/80" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <label htmlFor="copilot-input" className="sr-only">
            Ask the Copilot about this experiment
          </label>
          <input
            id="copilot-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={1000}
            placeholder="Ask about this experiment…"
            className="field min-w-0 flex-1 py-2 text-[12px]"
            autoComplete="off"
          />
          <button type="submit" className="btn-primary h-9 w-9 shrink-0 px-0 py-0" disabled={loading || input.trim().length === 0} aria-label="Send question">
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </form>
        <p className="mt-2 text-[10px] leading-snug text-muted/70">
          {status.mode === 'live'
            ? 'Live AI explains only the verified measurements and learning content supplied by the server.'
            : 'Demo Mode uses locally authored guidance and deterministic matching — no live model is called.'}
        </p>
      </div>
    </div>
  );
}
