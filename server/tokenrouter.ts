import { setTimeout as wait } from 'node:timers/promises';
import { z } from 'zod';
import type { CopilotReply } from '../src/simulations/types';
import type { Config } from './config';

export interface HistoryMessage { role: 'user' | 'assistant'; content: string }
interface CompletionInput {
  system: string;
  user: string;
  history?: HistoryMessage[];
  scope?: string;
  signal?: AbortSignal;
  onDelta?: (text: string) => void;
}

type Usage = { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
const codes = {
  AI_AUTH: [503, 'TokenRouter authentication failed. Check the server credential.'],
  AI_BUSY: [503, 'The AI queue is full. Please try again shortly.'],
  AI_CANCELLED: [499, 'Generation was stopped.'],
  AI_CONTEXT: [422, 'This request exceeds the configured context limit. Shorten the input or increase the server budget.'],
  AI_DUPLICATE: [409, 'This request is already running.'],
  AI_INTERRUPTED: [502, 'The model stream ended unexpectedly. Please try again.'],
  AI_INVALID_OUTPUT: [502, 'The model returned an unusable response. Please try again.'],
  AI_QUOTA: [503, 'The free model is not available for this account right now. Check your TokenRouter quota or account status.'],
  AI_RATE_LIMITED: [429, 'The free model is temporarily rate limited. Please try again shortly.'],
  AI_TIMEOUT: [504, 'The AI request timed out. Please try again.'],
  AI_TRUNCATED: [502, 'The model reached its output limit before finishing. Try a shorter request.'],
  AI_UNAVAILABLE: [503, 'The configured free model is temporarily unavailable. Please try again.'],
} as const;
export class AiError extends Error {
  readonly status: number;
  constructor(readonly code: keyof typeof codes, readonly retryAfterMs?: number) {
    super(codes[code][1]);
    this.status = codes[code][0];
  }
}

// A conservative byte-based proxy, not the provider tokenizer. Keep mandatory context and entire recent turns.
const estimate = (content: string) => Buffer.byteLength(content) + 8;
export function selectMessages(config: Config, input: CompletionInput) {
  const system = [input.system, config.systemPrompt].filter(Boolean).join('\n\nAdditional assistant guidance (task rules take precedence):\n');
  const mandatory = estimate(system) + estimate(input.user) + 8;
  let remaining = config.maxContextTokens - config.maxOutputTokens - mandatory;
  if (remaining < 0) throw new AiError('AI_CONTEXT');
  const recent: HistoryMessage[] = [];
  if (config.memory && input.history) {
    for (let i = input.history.length - 1; i > 0 && recent.length + 2 <= config.historyLimit; i--) {
      const reply = input.history[i];
      const question = input.history[i - 1];
      if (reply.role !== 'assistant' || question.role !== 'user') continue;
      const size = estimate(reply.content) + estimate(question.content);
      if (size > remaining) break;
      remaining -= size;
      recent.unshift(question, reply);
      i--;
    }
  }
  return { messages: [{ role: 'system' as const, content: system }, ...recent, { role: 'user' as const, content: input.user }] };
}

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
async function* readText(body: ReadableStream<Uint8Array> | null) {
  if (!body) throw new AiError('AI_INVALID_OUTPUT');
  const decoder = new TextDecoder();
  const reader = body.getReader();
  let total = 0;
  try {
    for (;;) {
      const read = await reader.read();
      if (read.done) break;
      total += read.value.byteLength;
      if (total > MAX_RESPONSE_BYTES) throw new AiError('AI_INVALID_OUTPUT');
      yield decoder.decode(read.value, { stream: true });
    }
    yield decoder.decode();
  } finally {
    void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

async function readJson(response: Response): Promise<unknown> {
  let body = '';
  for await (const chunk of readText(response.body)) body += chunk;
  return parseJson(body);
}

function parseJson(text: string): unknown {
  try { return JSON.parse(text); } catch { throw new AiError('AI_INVALID_OUTPUT'); }
}

export function parseJsonObject(text: string): unknown {
  const clean = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const first = clean.indexOf('{');
  const last = clean.lastIndexOf('}');
  if (first < 0 || last <= first) throw new AiError('AI_INVALID_OUTPUT');
  return parseJson(clean.slice(first, last + 1));
}

interface Envelope {
  choices?: { delta?: { content?: unknown }; message?: { content?: unknown }; finish_reason?: string | null }[];
  usage?: Usage;
  error?: { code?: unknown; type?: unknown; param?: unknown; message?: unknown };
}

function checkEnvelope(data: unknown): Envelope {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new AiError('AI_INVALID_OUTPUT');
  return data as Envelope;
}

function finishReason(reason?: string | null) {
  if (reason === 'length') throw new AiError('AI_TRUNCATED');
  if (reason && reason !== 'stop') throw new AiError('AI_INVALID_OUTPUT');
}

async function consumeStream(response: Response, append: (text: string) => void) {
  let buffer = '';
  let usage: Usage | undefined;
  let reason: string | null | undefined;
  for await (const text of readText(response.body)) {
    buffer += text;
    let boundary: RegExpExecArray | null;
    while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
      const data = buffer.slice(0, boundary.index).split(/\r?\n/)
        .filter((line) => line.startsWith('data:')).map((line) => line.slice(5).replace(/^ /, '')).join('\n');
      buffer = buffer.slice(boundary.index + boundary[0].length);
      if (!data.trim()) continue;
      if (data.trim() === '[DONE]') {
        finishReason(reason);
        return usage;
      }
      const event = checkEnvelope(parseJson(data));
      if (event.error) throw new AiError('AI_INTERRUPTED');
      const first = event.choices?.[0];
      if (typeof first?.delta?.content === 'string') append(first.delta.content);
      reason = first?.finish_reason ?? reason;
      usage = event.usage ?? usage;
    }
  }
  throw new AiError('AI_INTERRUPTED');
}

function retryAfter(header: string | null): number | undefined {
  if (header === null) return undefined;
  const numeric = Number(header);
  const ms = Number.isFinite(numeric) ? numeric * 1000 : Date.parse(header) - Date.now();
  return Number.isFinite(ms) ? Math.max(0, ms) : undefined;
}

function httpError(response: Response) {
  const delay = retryAfter(response.headers.get('retry-after'));
  if (response.status === 401 || response.status === 403) return new AiError('AI_AUTH');
  if (response.status === 402) return new AiError('AI_QUOTA');
  if (response.status === 429) return new AiError('AI_RATE_LIMITED', delay);
  if (response.status === 408 || response.status >= 500) return new AiError('AI_UNAVAILABLE', delay);
  return new AiError('AI_INVALID_OUTPUT');
}

function createQueue(concurrency: number) {
  let active = 0;
  const pending: (() => void)[] = [];
  function release() {
    active--;
    pending.shift()?.();
  }
  function acquire(signal: AbortSignal): Promise<() => void> {
    signal.throwIfAborted();
    if (active < concurrency) { active++; return Promise.resolve(release); }
    if (pending.length >= Math.max(8, concurrency * 4)) throw new AiError('AI_BUSY');
    return new Promise((resolve, reject) => {
      const start = () => {
        signal.removeEventListener('abort', abort);
        active++;
        resolve(release);
      };
      const abort = () => {
        const index = pending.indexOf(start);
        if (index !== -1) pending.splice(index, 1);
        reject(signal.reason);
      };
      pending.push(start);
      signal.addEventListener('abort', abort, { once: true });
    });
  }
  return { acquire };
}

export function createTokenRouter(config: Config, fetcher: typeof fetch = fetch, onUsage?: (usage: Usage) => void) {
  const queue = createQueue(config.maxConcurrent);
  const inFlight = new Set<string>();
  let optionalParameters = true;
  async function complete(input: CompletionInput): Promise<string> {
    const { apiKey, baseUrl, model } = config;
    if (!apiKey || !baseUrl || !model) throw new AiError('AI_AUTH');
    const { messages } = selectMessages(config, input);
    const duplicateKey = input.scope === undefined ? undefined : JSON.stringify([input.scope, messages]);
    if (duplicateKey && inFlight.has(duplicateKey)) throw new AiError('AI_DUPLICATE');
    if (duplicateKey) inFlight.add(duplicateKey);
    const deadline = AbortSignal.timeout(config.timeoutMs);
    const signal = input.signal ? AbortSignal.any([input.signal, deadline]) : deadline;
    const expires = Date.now() + config.timeoutMs;
    let release: (() => void) | undefined;
    try {
      release = await queue.acquire(signal);
      for (let attempt = 0; ; attempt++) {
        signal.throwIfAborted();
        let answer = '';
        const append = (content: string) => {
          if (!content) return;
          answer += content;
          input.onDelta?.(content);
        };
        try {
          const sentOptional = optionalParameters;
          const response = await fetcher(`${baseUrl}/chat/completions`, {
            method: 'POST', redirect: 'error', signal,
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model, messages, stream: config.stream, max_tokens: config.maxOutputTokens,
              ...(sentOptional ? { temperature: config.temperature, top_p: config.topP } : {}),
              ...(sentOptional && config.stream && config.includeUsage ? { stream_options: { include_usage: true } } : {}),
            }),
          });
          if (!response.ok) {
            if (response.status === 400 && sentOptional && attempt < config.maxRetries) {
              let detail: Envelope['error'];
              try { detail = checkEnvelope(await readJson(response)).error; } catch { signal.throwIfAborted(); }
              const fields = [detail?.param, detail?.message, detail?.code].filter((value) => typeof value === 'string').join(' ');
              if (/\b(?:temperature|top_p|stream_options|include_usage)\b/i.test(fields)) {
                optionalParameters = false;
                continue;
              }
            } else {
              void response.body?.cancel().catch(() => undefined);
            }
            const error = httpError(response);
            if (response.status !== 404 && response.status !== 408 && response.status !== 429 && response.status < 500) throw error;
            if (response.status === 404) throw new AiError('AI_UNAVAILABLE');
            throw error;
          }
          let usage: Usage | undefined;
          if (response.headers.get('content-type')?.includes('text/event-stream')) {
            usage = await consumeStream(response, append);
          } else {
            const data = checkEnvelope(await readJson(response));
            const first = data.choices?.[0];
            finishReason(first?.finish_reason);
            if (typeof first?.message?.content === 'string') append(first.message.content);
            usage = data.usage;
          }
          if (!answer.trim()) throw new AiError('AI_INVALID_OUTPUT');
          if (config.includeUsage && usage) onUsage?.(usage);
          return answer;
        } catch (error) {
          signal.throwIfAborted();
          const safe = error instanceof AiError ? error : new AiError(answer ? 'AI_INTERRUPTED' : 'AI_UNAVAILABLE');
          if (answer || attempt >= config.maxRetries || !['AI_RATE_LIMITED', 'AI_UNAVAILABLE'].includes(safe.code)) throw safe;
          const delay = Math.max(safe.retryAfterMs ?? 0, config.retryDelayMs * (config.exponentialBackoff ? 2 ** attempt : 1));
          if (delay >= expires - Date.now()) throw safe;
          await wait(delay, undefined, { signal });
        }
      }
    } catch (error) {
      if (input.signal?.aborted) throw new AiError('AI_CANCELLED');
      if (deadline.aborted) throw new AiError('AI_TIMEOUT');
      throw error;
    } finally {
      release?.();
      if (duplicateKey) inFlight.delete(duplicateKey);
    }
  }
  return { complete };
}

export const META_MARKER = '\n<<<SIMUVERSE_META>>>';
const replyMetadata = z.object({
  followUpQuestions: z.array(z.string().trim().min(1).max(240)).max(5).optional(),
  uncertainty: z.string().trim().max(800).optional(),
});

export class MarkdownReply {
  private buffer = '';
  private answer = '';
  private inMetadata = false;
  private truncated = false;
  constructor(private readonly onDelta?: (text: string) => void) {}
  private publish(text: string) {
    const visible = text.slice(0, Math.max(0, 8000 - this.answer.length));
    if (visible.length < text.length && text.slice(visible.length).trim()) this.truncated = true;
    if (!visible) return;
    this.answer += visible;
    this.onDelta?.(visible);
  }
  push(text: string) {
    this.buffer += text;
    if (this.inMetadata) return;
    const marker = this.buffer.indexOf(META_MARKER);
    if (marker >= 0) {
      this.publish(this.buffer.slice(0, marker));
      this.buffer = this.buffer.slice(marker + META_MARKER.length);
      this.inMetadata = true;
      return;
    }
    let suffix = Math.min(this.buffer.length, META_MARKER.length - 1);
    while (suffix > 0 && !this.buffer.endsWith(META_MARKER.slice(0, suffix))) suffix--;
    const end = this.buffer.length - suffix;
    this.publish(this.buffer.slice(0, end));
    this.buffer = this.buffer.slice(end);
  }
  finish(): CopilotReply {
    let metadata: z.infer<typeof replyMetadata> | undefined;
    if (this.inMetadata) {
      try { metadata = replyMetadata.safeParse(parseJsonObject(this.buffer)).data; } catch { /* optional model metadata */ }
    } else {
      this.publish(this.buffer);
    }
    if (this.truncated) throw new AiError('AI_TRUNCATED');
    const answer = this.answer.trim();
    if (!answer) throw new AiError('AI_INVALID_OUTPUT');
    return { answer, followUpQuestions: [...new Set(metadata?.followUpQuestions ?? [])].slice(0, 3), uncertainty: metadata?.uncertainty || undefined };
  }
}
