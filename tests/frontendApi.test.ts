import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAiStatus, generateExperiment, requestCopilot } from '../src/lib/api';
import { simulations } from '../src/simulations/registry';
import type { SimulationResult } from '../src/simulations/types';

const payload = {
  meta: simulations[0], params: {}, result: {} as SimulationResult,
  question: 'What happened?', difficulty: 'beginner' as const,
};
const reply = { mode: 'live', reply: { answer: 'Final café', followUpQuestions: ['Next?'], uncertainty: 'Approximate' }, warning: 'Note' };
const frame = (event: object) => `data: ${JSON.stringify(event)}\n\n`;
const streamResponse = (stream: ReadableStream<Uint8Array>) => new Response(stream, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } });
const encode = (text: string) => new TextEncoder().encode(text);
const mockFetch = (impl: typeof fetch) => vi.stubGlobal('fetch', vi.fn(impl));

afterEach(() => { vi.unstubAllGlobals(); });

describe('browser AI transport', () => {
  it('preserves the server deadline and history limit from status', async () => {
    mockFetch(async () => Response.json({ mode: 'live', configured: true, model: 'test-model', imageAnalysis: false, timeoutMs: 120000, historyLimit: 2 }));
    await expect(fetchAiStatus()).resolves.toMatchObject({ reachable: true, timeoutMs: 120000, imageAnalysis: false, historyLimit: 2 });
  });

  it('negotiates SSE, sends history, and decodes split UTF-8 frames before replacing partial text with the done result', async () => {
    const bytes = encode(frame({ type: 'delta', text: 'café' }) + frame({ type: 'done', result: reply }));
    const history = [{ role: 'user' as const, content: 'A question' }, { role: 'assistant' as const, content: 'An answer' }];
    const onDelta = vi.fn();
    mockFetch(async (url, init) => {
      expect(url).toBe('/api/copilot');
      expect(new Headers(init?.headers).get('Accept')).toBe('text/event-stream');
      expect(JSON.parse(String(init?.body)).history).toEqual(history);
      return streamResponse(new ReadableStream({ start(controller) {
        for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
        controller.close();
      } }));
    });
    await expect(requestCopilot({ ...payload, history }, { onDelta })).resolves.toEqual(reply);
    expect(onDelta.mock.calls).toEqual([['café']]);
  });

  it('uses a JSON result when the server responds without a stream', async () => {
    mockFetch(async (_, init) => {
      expect(init?.signal).toBeUndefined(); // Leave the POST deadline to the server by default.
      return Response.json(reply);
    });
    await expect(requestCopilot(payload)).resolves.toEqual(reply);
  });

  it('preserves a streaming error and its code without replaying the request', async () => {
    mockFetch(async () => streamResponse(new Response(frame({ type: 'error', error: 'Upstream deadline', code: 'AI_TIMEOUT' })).body!));
    await expect(requestCopilot(payload)).rejects.toMatchObject({ message: 'Upstream deadline', code: 'AI_TIMEOUT' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('reports an interrupted stream instead of replacing its partial answer with demo output', async () => {
    const onDelta = vi.fn();
    mockFetch(async () => streamResponse(new Response(frame({ type: 'delta', text: 'Partial' })).body!));
    await expect(requestCopilot(payload, { onDelta })).rejects.toMatchObject({ code: 'STREAM_INTERRUPTED' });
    expect(onDelta.mock.calls).toEqual([['Partial']]);
  });

  it('passes explicit cancellation to fetch without entering offline fallback', async () => {
    const aborter = new AbortController();
    const operation = vi.fn();
    mockFetch(async (_, init) => new Promise((_, reject) => {
      init?.signal?.addEventListener('abort', () => { operation(); reject(init.signal!.reason); });
    }));
    const request = requestCopilot(payload, { signal: aborter.signal, timeoutMs: 800 });
    aborter.abort();
    await expect(request).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(operation).toHaveBeenCalledTimes(1);
  }, 1000);

  it('distinguishes an optional timeout from the user cancelling a POST', async () => {
    const aborter = new AbortController();
    mockFetch(async (_, init) => new Promise((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
    }));
    await expect(requestCopilot(payload, { signal: aborter.signal, timeoutMs: 10 })).rejects.toMatchObject({ code: 'TIMEOUT' });
    expect(aborter.signal.aborted).toBe(false);
  });

  it('preserves API errors and only falls back on a fetch startup network failure', async () => {
    mockFetch(async () => Response.json({ error: 'Slow down', code: 'AI_RATE_LIMIT' }, { status: 429 }));
    await expect(generateExperiment({ prompt: 'Pendulum' })).rejects.toMatchObject({ message: 'Slow down', code: 'AI_RATE_LIMIT', status: 429 });
    mockFetch(async () => { throw new TypeError('Failed to fetch'); });
    await expect(generateExperiment({ prompt: 'Pendulum' })).resolves.toMatchObject({ mode: 'demo' });
  });

  it('falls back only on an explicit offline dev proxy marker, not live JSON 503 errors', async () => {
    mockFetch(async () => Response.json({ code: 'DEV_API_OFFLINE' }, { status: 503 }));
    await expect(generateExperiment({ prompt: 'Pendulum' })).resolves.toMatchObject({ mode: 'demo' });
    const demoResult = payload.meta.compute(payload.meta.defaultParams);
    await expect(requestCopilot({ ...payload, result: demoResult })).resolves.toMatchObject({ mode: 'demo' });
    mockFetch(async () => Response.json({ code: 'AI_UNAVAILABLE', error: 'Model unavailable' }, { status: 503 }));
    await expect(generateExperiment({ prompt: 'Pendulum' })).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
  });

  it('does not fall back on a post-header body failure', async () => {
    mockFetch(async () => new Response(new ReadableStream({ start(c) { c.error(new TypeError('Connection reset')); } })));
    await expect(generateExperiment({ prompt: 'Pendulum' })).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });
});
