import type {
  AiMode,
  CopilotReply,
  Difficulty,
  ExperimentConfig,
  ParameterValues,
  SimulationResult,
} from '../simulations/types';
import type { RegisteredSimulation } from '../simulations/registry';
import { demoCopilot, generateDemoExperiment } from './demoAi';

export interface AiStatus {
  mode: AiMode;
  configured: boolean;
  reachable: boolean;
  model: string | null;
  imageAnalysis: boolean;
  timeoutMs?: number;
  historyLimit?: number;
  simulationCount?: number;
  reason?: string;
}

export interface GenerateResult {
  mode: AiMode;
  config: ExperimentConfig;
  warning?: string;
}

export interface CopilotResult {
  mode: AiMode;
  reply: CopilotReply;
  warning?: string;
}

export interface CopilotHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface RequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(message: string, code = 'API_ERROR', status = 0) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

const OFFLINE_WARNING =
  'The API server could not be reached, so this result was produced entirely in your browser by the offline deterministic Demo Mode.';

function isOffline(error: unknown): boolean {
  return error instanceof ApiError && (error.code === 'NETWORK' || error.status === 503 && error.code === 'DEV_API_OFFLINE');
}

function requestSignal({ signal, timeoutMs }: RequestOptions): AbortSignal | undefined {
  if (timeoutMs === undefined) return signal;
  const deadline = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, deadline]) : deadline;
}

function cancellationError(signal: AbortSignal | undefined): ApiError | undefined {
  if (!signal?.aborted) return;
  return signal.reason?.name === 'TimeoutError'
    ? new ApiError('The server took too long to respond. Please try again.', 'TIMEOUT')
    : new ApiError('Request cancelled.', 'CANCELLED');
}

async function startRequest(path: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  let response: Response;
  try {
    signal?.throwIfAborted();
    response = await fetch(path, { ...init, headers, signal });
  } catch (error) {
    const cancelled = cancellationError(signal);
    if (cancelled) throw cancelled;
    // Fetch rejects with TypeError for transport failures before a response is available.
    if (error instanceof TypeError) throw new ApiError('Could not reach the SimuVerse API server.', 'NETWORK');
    throw error;
  }
  const cancelled = cancellationError(signal);
  if (cancelled) throw cancelled;
  return response;
}

async function readJson<T>(response: Response, signal?: AbortSignal): Promise<T> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    const cancelled = cancellationError(signal);
    if (cancelled) throw cancelled;
    if (response.ok) throw new ApiError('The server returned an unreadable response.', 'INVALID_RESPONSE', response.status);
  }
  const cancelled = cancellationError(signal);
  if (cancelled) throw cancelled;
  if (!response.ok) {
    const obj = (payload ?? {}) as { error?: string; code?: string };
    throw new ApiError(obj.error || `Request failed with HTTP ${response.status}.`, obj.code || 'HTTP_ERROR', response.status);
  }
  if (!payload || typeof payload !== 'object') {
    throw new ApiError('The server returned an unexpected response.', 'INVALID_RESPONSE', response.status);
  }
  return payload as T;
}

function isCopilotResult(value: unknown): value is CopilotResult {
  if (!value || typeof value !== 'object') return false;
  const { mode, reply, warning } = value as Partial<CopilotResult>;
  return (mode === 'live' || mode === 'demo') && !!reply && typeof reply.answer === 'string'
    && Array.isArray(reply.followUpQuestions) && reply.followUpQuestions.every((item) => typeof item === 'string')
    && (reply.uncertainty === undefined || typeof reply.uncertainty === 'string')
    && (warning === undefined || typeof warning === 'string');
}

async function readCopilotStream(response: Response, signal?: AbortSignal, onDelta?: (text: string) => void): Promise<CopilotResult> {
  const interrupted = () => new ApiError('The Copilot reply was interrupted before it finished. Please try again.', 'STREAM_INTERRUPTED');
  const reader = response.body?.getReader();
  if (!reader) throw interrupted();
  const decoder = new TextDecoder();
  let buffer = '';
  const cancelRead = () => { void reader.cancel().catch(() => undefined); };
  signal?.addEventListener('abort', cancelRead, { once: true });
  try {
    for (;;) {
      const cancelled = cancellationError(signal);
      if (cancelled) throw cancelled;
      const chunk = await reader.read();
      if (signal?.aborted) throw cancellationError(signal);
      if (chunk.done) throw interrupted();
      buffer += decoder.decode(chunk.value, { stream: true });
      let boundary: RegExpExecArray | null;
      while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
        const frame = buffer.slice(0, boundary.index);
        buffer = buffer.slice(boundary.index + boundary[0].length);
        const data = frame.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5).replace(/^ /, '')).join('\n');
        if (!data) continue;
        const event = JSON.parse(data) as { type?: string; text?: string; error?: string; code?: string; result?: unknown } | null;
        if (event?.type === 'delta' && typeof event.text === 'string') onDelta?.(event.text);
        else if (event?.type === 'done' && isCopilotResult(event.result) && event.result.mode === 'live') return event.result;
        else if (event?.type === 'error' && typeof event.error === 'string') {
          throw new ApiError(event.error, typeof event.code === 'string' ? event.code : 'STREAM_ERROR');
        } else throw interrupted();
        if (signal?.aborted) throw cancellationError(signal);
      }
    }
  } catch (error) {
    throw cancellationError(signal) ?? (error instanceof ApiError ? error : interrupted());
  } finally {
    signal?.removeEventListener('abort', cancelRead);
    cancelRead();
    reader.releaseLock();
  }
}

export async function fetchAiStatus(): Promise<AiStatus> {
  try {
    const signal = requestSignal({ timeoutMs: 6000 });
    const status = await readJson<AiStatus>(await startRequest('/api/status', { method: 'GET' }, signal), signal);
    return { ...status, reachable: true };
  } catch (error) {
    return {
      mode: 'demo',
      configured: false,
      reachable: false,
      model: null,
      imageAnalysis: false,
      reason:
        error instanceof ApiError && error.code === 'TIMEOUT'
          ? 'The API server did not respond in time.'
          : 'The API server is not reachable, so SimuVerse AI is running in in-browser offline Demo Mode.',
    };
  }
}

// POST requests use the server's configured overall deadline by default.
export async function generateExperiment(payload: {
  prompt: string;
  subject?: string;
  difficulty?: Difficulty;
}, options: RequestOptions = {}): Promise<GenerateResult> {
  const signal = requestSignal(options);
  try {
    const response = await startRequest('/api/generate', { method: 'POST', body: JSON.stringify(payload) }, signal);
    return await readJson<GenerateResult>(response, signal);
  } catch (error) {
    if (isOffline(error)) {
      return { mode: 'demo', config: generateDemoExperiment(payload), warning: OFFLINE_WARNING };
    }
    throw error;
  }
}

export async function requestCopilot(payload: {
  meta: RegisteredSimulation;
  params: ParameterValues;
  result: SimulationResult;
  question: string;
  action?: string;
  difficulty: Difficulty;
  history?: CopilotHistoryMessage[];
}, options: RequestOptions & { onDelta?: (text: string) => void } = {}): Promise<CopilotResult> {
  const { meta, params, result, question, action, difficulty, history } = payload;
  const signal = requestSignal(options);
  try {
    const response = await startRequest('/api/copilot', {
      method: 'POST',
      headers: { Accept: 'text/event-stream' },
      body: JSON.stringify({ simulationId: meta.id, params, question, action, difficulty, history }),
    }, signal);
    if (response.ok && /^text\/event-stream(?:\s*;|$)/i.test(response.headers.get('Content-Type') ?? '')) {
      return readCopilotStream(response, signal, options.onDelta);
    }
    const json = await readJson<unknown>(response, signal);
    if (!isCopilotResult(json)) throw new ApiError('The server returned an unexpected Copilot reply.', 'INVALID_RESPONSE', response.status);
    return json;
  } catch (error) {
    if (isOffline(error)) {
      return { mode: 'demo', reply: demoCopilot(meta, params, result, difficulty, action, question), warning: OFFLINE_WARNING };
    }
    throw error;
  }
}

