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
  Square,
  TriangleAlert,
  WifiOff,
} from 'lucide-react';
import type { Difficulty, ParameterValues, SimulationResult } from '../simulations/types';
import type { RegisteredSimulation } from '../simulations/registry';
import { ApiError, requestCopilot, type CopilotHistoryMessage } from '../lib/api';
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
  followUps?: string[];
  uncertainty?: string;
  mode?: 'live' | 'demo';
  warning?: string;
  partial?: 'streaming' | 'stopped' | 'interrupted';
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
}

let messageCounter = 0;
const nextMessageId = () => `msg-${Date.now()}-${messageCounter++}`;

interface CompletedTurn {
  contextKey: string;
  question: string;
  answer: string;
}

interface PendingTurn {
  assistantId: string;
  contextKey: string;
  action?: string;
  question: string;
}

const QUESTION_LIMIT = 1200;

export function buildCopilotHistory(turns: CompletedTurn[], contextKey: string, limit = 100): CopilotHistoryMessage[] {
  const cap = Number.isFinite(limit) ? Math.min(100, Math.max(0, limit)) : 100;
  const pairs: CopilotHistoryMessage[][] = [];
  for (let i = turns.length - 1; i >= 0 && pairs.length * 2 + 2 <= cap; i--) {
    const { contextKey: key, question, answer } = turns[i];
    const content = question.trim().slice(0, QUESTION_LIMIT);
    const reply = answer.trim().slice(0, 8000);
    if (key === contextKey && content && reply) pairs.push([{ role: 'user', content }, { role: 'assistant', content: reply }]);
  }
  return pairs.reverse().flat();
}

export function Copilot({ meta, params, result, difficulty, learningObjectives, predictionQuestion, className }: CopilotProps) {
  const { status } = useAiStatus();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stopped, setStopped] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const retryRef = useRef<PendingTurn | null>(null);
  const activeRef = useRef<{ controller: AbortController; turn: PendingTurn } | null>(null);
  const completedRef = useRef<CompletedTurn[]>([]);
  const contextKey = useMemo(
    () => JSON.stringify([meta.id, difficulty, Object.entries(params).sort(([a], [b]) => a.localeCompare(b))]),
    [meta.id, difficulty, params],
  );

  const cancelActive = useCallback(() => {
    const active = activeRef.current;
    activeRef.current = null;
    active?.controller.abort();
    return active?.turn;
  }, []);

  useEffect(() => () => { cancelActive(); }, [cancelActive]);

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
    async (payload: { action?: string; question: string; label?: string }, previous?: PendingTurn) => {
      const question = payload.question.trim().slice(0, QUESTION_LIMIT);
      if (!question || activeRef.current) return;
      const turn = previous ?? { assistantId: nextMessageId(), contextKey, question, action: payload.action };
      const controller = new AbortController();
      const active = { controller, turn };
      activeRef.current = active;
      retryRef.current = null;
      setError(null);
      setStopped(false);
      const createdAt = new Date().toISOString();
      if (!previous) {
        const message: ChatMessage = { id: nextMessageId(), role: 'user', text: payload.label ?? question, contextKey, createdAt };
        setMessages((prev) => [...prev, message]);
      }
      setLoading(true);
      let partial = '';
      const showReply = (reply: Pick<ChatMessage, 'text' | 'mode' | 'followUps' | 'uncertainty' | 'warning' | 'partial'>) => {
        const message: ChatMessage = { id: turn.assistantId, role: 'assistant', contextKey, createdAt, ...reply };
        setMessages((prev) => prev.some((m) => m.id === message.id)
          ? prev.map((m) => m.id === message.id ? message : m)
          : [...prev, message]);
      };
      try {
        const res = await requestCopilot({
          meta,
          params: { ...params },
          result,
          question,
          action: turn.action,
          difficulty,
          history: buildCopilotHistory(completedRef.current, contextKey, status.historyLimit),
        }, {
          signal: controller.signal,
          onDelta: (text) => {
            if (!text || activeRef.current !== active) return;
            partial += text;
            showReply({ text: partial, mode: 'live', partial: 'streaming' });
          },
        });
        if (activeRef.current !== active) return;
        completedRef.current.push({ contextKey, question, answer: res.reply.answer });
        showReply({ text: res.reply.answer, followUps: res.reply.followUpQuestions, uncertainty: res.reply.uncertainty, mode: res.mode, warning: res.warning });
      } catch (err) {
        if (activeRef.current !== active) return;
        if (partial) showReply({ text: partial, mode: 'live', partial: 'interrupted' });
        retryRef.current = turn;
        setError(err instanceof ApiError ? err.message : 'The Copilot could not produce a reply. Please try again.');
      } finally {
        if (activeRef.current === active) {
          activeRef.current = null;
          setLoading(false);
        }
      }
    },
    [contextKey, difficulty, meta, params, result, status.historyLimit],
  );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const question = input.trim();
    if (!question || activeRef.current) return;
    setInput('');
    void run({ question });
  };

  const retry = () => {
    const last = retryRef.current;
    if (last?.contextKey === contextKey) void run(last, last);
  };

  const stop = () => {
    const turn = cancelActive();
    if (!turn) return;
    setMessages((prev) => prev.map((m) => m.id === turn.assistantId && m.partial === 'streaming' ? { ...m, partial: 'stopped' } : m));
    setLoading(false);
    setStopped(true);
  };

  const clearChat = () => {
    cancelActive();
    completedRef.current = [];
    retryRef.current = null;
    setMessages([]);
    setError(null);
    setLoading(false);
    setStopped(false);
  };

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <div className="ui-pane-header flex items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[color:rgb(var(--ui-accent)/0.15)] text-[color:rgb(var(--ui-accent))]">
            <Bot className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-sm font-semibold leading-tight text-[color:rgb(var(--ui-ink))]">AI Copilot</h2>
            <p className="text-xs leading-tight text-[color:rgb(var(--ui-muted))]">Grounded in this run</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold',
              status.mode === 'live'
                ? 'border-[color:rgb(var(--ui-success)/0.3)] bg-[color:rgb(var(--ui-success)/0.1)] text-[color:rgb(var(--ui-success))]'
                : 'border-[color:rgb(var(--ui-warn)/0.25)] bg-[color:rgb(var(--ui-warn)/0.1)] text-[color:rgb(var(--ui-warn))]',
            )}
            title={status.mode === 'live' ? `Live AI via ${status.model}` : status.reason ?? 'Offline Demo Mode'}
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', status.mode === 'live' ? 'bg-[color:rgb(var(--ui-success))]' : 'bg-[color:rgb(var(--ui-warn))]')} aria-hidden="true" />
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
          <p className="text-xs font-semibold text-[color:rgb(var(--ui-muted)/0.88)]">Experiment objectives</p>
          <ul className="mt-2 space-y-1.5">
            {learningObjectives.slice(0, 3).map((objective) => (
              <li key={objective} className="flex gap-2 text-[13px] leading-snug text-[color:rgb(var(--ui-copy))]">
                <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-[color:rgb(var(--ui-accent))]" aria-hidden="true" />
                <span>{objective}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 rounded-lg border border-[color:rgb(var(--ui-accent)/0.2)] bg-[color:rgb(var(--ui-accent)/0.07)] p-2.5">
            <p className="text-xs font-semibold text-[color:rgb(var(--ui-accent))]">Predict first</p>
            <p className="mt-1 text-[13px] leading-snug text-[color:rgb(var(--ui-copy))]">{predictionQuestion}</p>
          </div>
        </div>

        {hasStaleMessage && !loading ? (
          <div className="flex items-start gap-2 rounded-xl border border-[color:rgb(var(--ui-warn)/0.25)] bg-[color:rgb(var(--ui-warn)/0.07)] px-3 py-2 text-xs leading-snug text-[color:rgb(var(--ui-warn))]">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>The experiment context has changed. Earlier replies still reflect the settings at the time they were asked.</span>
          </div>
        ) : null}

        {messages.map((message) =>
          message.role === 'user' ? (
            <div key={message.id} className="flex justify-end">
              <div className="ui-student-message leading-snug">
                {message.text}
              </div>
            </div>
          ) : (
            <article key={message.id} className="ui-assistant-reply">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold',
                    message.mode === 'live' ? 'border-[color:rgb(var(--ui-success)/0.25)] bg-[color:rgb(var(--ui-success)/0.1)] text-[color:rgb(var(--ui-success))]' : 'border-[color:rgb(var(--ui-warn)/0.25)] bg-[color:rgb(var(--ui-warn)/0.1)] text-[color:rgb(var(--ui-warn))]',
                  )}
                >
                  {message.mode === 'live' ? <Sparkles className="h-2.5 w-2.5" aria-hidden="true" /> : <WifiOff className="h-2.5 w-2.5" aria-hidden="true" />}
                  {message.mode === 'live' ? 'Live AI' : 'Offline demo guidance'}
                </span>
                <span className="text-xs text-[color:rgb(var(--ui-muted)/0.88)]">{formatDateTime(message.createdAt)}</span>
                {message.partial && message.partial !== 'streaming' ? (
                  <span className="text-xs text-[color:rgb(var(--ui-warn))]">Partial reply · {message.partial}</span>
                ) : null}
              </div>
              {message.warning ? (
                <p className="mb-2 rounded-lg border border-[color:rgb(var(--ui-warn)/0.2)] bg-[color:rgb(var(--ui-warn)/0.06)] px-2.5 py-1.5 text-xs leading-snug text-[color:rgb(var(--ui-warn)/0.9)]">{message.warning}</p>
              ) : null}
              <RichText text={message.text} />
              {message.uncertainty ? (
                <p className="mt-2.5 border-t border-[color:rgb(var(--ui-line)/0.54)] pt-2 text-xs leading-snug text-[color:rgb(var(--ui-muted))]">
                  <span className="font-semibold text-[color:rgb(var(--ui-copy))]">Uncertainty: </span>
                  {message.uncertainty}
                </p>
              ) : null}
              {message.followUps && message.followUps.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {message.followUps.slice(0, 3).map((question) => (
                    <button
                      key={question}
                      type="button"
                      className="chip max-w-full text-left text-xs"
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
          <div className="flex items-center gap-2 rounded-lg border border-[color:rgb(var(--ui-line)/0.54)] bg-[color:rgb(var(--ui-ink)/0.025)] px-3.5 py-3 text-[12px] text-[color:rgb(var(--ui-muted))]" role="status">
            <LoaderCircle className="h-4 w-4 animate-spin text-[color:rgb(var(--ui-accent))]" aria-hidden="true" />
            {messages.some((m) => m.partial === 'streaming') ? 'Receiving the reply…' : status.mode === 'live' ? 'Reasoning with the verified measurements…' : 'Preparing guidance…'}
          </div>
        ) : null}

        {stopped ? <p className="text-xs text-[color:rgb(var(--ui-muted))]" role="status">Copilot generation stopped.</p> : null}

        {error ? (
          <div className="rounded-xl border border-[color:rgb(var(--ui-danger)/0.25)] bg-[color:rgb(var(--ui-danger)/0.08)] px-3 py-2.5 text-[13px] leading-snug text-[color:rgb(var(--ui-danger))]" role="alert">
            <div className="flex items-start gap-2">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p>{error}</p>
                {retryRef.current?.contextKey === contextKey ? (
                  <button type="button" className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[color:rgb(var(--ui-danger)/0.25)] px-2.5 py-1 text-xs font-semibold text-[color:rgb(var(--ui-danger))] hover:bg-[color:rgb(var(--ui-danger)/0.1)]" onClick={retry}>
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Retry
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <div className="border-t border-[color:rgb(var(--ui-line)/0.54)] px-4 pb-4 pt-3">
        <div className="mb-2 grid grid-cols-2 gap-1.5" role="group" aria-label="Copilot quick actions">
          {QUICK_ACTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.action}
                type="button"
                disabled={loading}
                onClick={() => void run({ action: item.action, question: item.prompt, label: item.label })}
                className="flex items-center gap-1.5 rounded-lg border border-[color:rgb(var(--ui-line)/0.63)] bg-[color:rgb(var(--ui-ink)/0.025)] px-2 py-1.5 text-left text-xs font-medium leading-tight text-[color:rgb(var(--ui-copy))] transition-colors hover:border-[color:rgb(var(--ui-accent)/0.3)] hover:bg-[color:rgb(var(--ui-accent)/0.05)] hover:text-[color:rgb(var(--ui-ink))] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-[color:rgb(var(--ui-accent)/0.8)]" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
        <form onSubmit={handleSubmit} className="ui-composer">
          <label htmlFor="copilot-input" className="sr-only">
            Ask the Copilot about this experiment
          </label>
          <input
            id="copilot-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={QUESTION_LIMIT}
            placeholder="Ask about this experiment…"
            className="field min-w-0 flex-1 py-2"
            autoComplete="off"
          />
          {loading ? (
            <button type="button" className="btn-secondary h-9 shrink-0 gap-1.5 px-2.5 py-0 text-xs" onClick={stop} aria-label="Stop generating">
              <Square className="h-3 w-3" aria-hidden="true" /> Stop
            </button>
          ) : (
            <button type="submit" className="btn-primary h-9 w-9 shrink-0 px-0 py-0" disabled={input.trim().length === 0} aria-label="Send question">
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </form>
        <p className="mt-2 text-xs leading-snug text-[color:rgb(var(--ui-muted)/0.88)]">
          {status.mode === 'live'
            ? 'Live AI explains only the verified measurements and learning content supplied by the server.'
            : 'Demo Mode uses locally authored guidance and deterministic matching — no live model is called.'}
        </p>
      </div>
    </div>
  );
}
