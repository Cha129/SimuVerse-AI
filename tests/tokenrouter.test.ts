import { describe, expect, it } from 'vitest';
import { readConfig } from '../server/config';
import { createTokenRouter, selectMessages, MarkdownReply } from '../server/tokenrouter';

const config = (overrides: Record<string, string> = {}) => readConfig({
  OPENAI_API_KEY: 'test-key', OPENAI_MODEL: 'deepseek/deepseek-v4.1-flash-1214-free',
  OPENAI_BASE_URL: 'https://api.tokenrouter.com/v1', AI_RETRY_DELAY_MS: '10', ...overrides,
});
const completion = () => Response.json({ choices: [{ message: { content: 'Hello' }, finish_reason: 'stop' }] });
const system = 'Be concise.';
const user = 'What is a pendulum?';
const input = { system, user };
const sse = (chunks: string[]) => new Response(new ReadableStream({ start(c) {
  for (const chunk of chunks) c.enqueue(new TextEncoder().encode(chunk));
  c.close();
} }), { headers: { 'Content-Type': 'text/event-stream' } });

it('uses the configured JSON protocol with no alternate model, credentials in headers, and no redirects', async () => {
  const conf = config({ AI_STREAM: 'false', AI_TEMPERATURE: '0.5', AI_MAX_OUTPUT_TOKENS: '500' });
  const client = createTokenRouter(conf, async (url, init) => {
    expect(url).toBe(`${conf.baseUrl}/chat/completions`);
    expect(init?.redirect).toBe('error');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer test-key');
    expect(JSON.parse(String(init?.body))).toEqual({ model: conf.model, stream: false, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: 500, temperature: 0.5, top_p: 0.95 });
    return completion();
  });
  expect(await client.complete(input)).toBe('Hello');
});

it('retries temporary failures but promptly and safely surfaces authentication errors', async () => {
  let calls = 0;
  const client = createTokenRouter(config({ AI_STREAM: 'false' }), async () => {
    calls++;
    if (calls === 1) return new Response('try later', { status: 429, headers: { 'Retry-After': '0' } });
    if (calls === 2) return new Response('temporary outage', { status: 503 });
    if (calls === 3) return completion();
    return new Response('secret test-key', { status: 401 });
  });
  expect(await client.complete(input)).toBe('Hello');
  expect(calls).toBe(3);
  await expect(client.complete(input)).rejects.toMatchObject({ code: 'AI_AUTH' });
  expect(calls).toBe(4);
});

it('omits sampling and optional usage after an upstream unsupported-parameter rejection', async () => {
  let calls = 0;
  const client = createTokenRouter(config(), async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    if (++calls === 1) return Response.json({ error: { param: 'temperature', message: 'unsupported' } }, { status: 400 });
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('top_p');
    expect(body).not.toHaveProperty('stream_options');
    return sse(['data: {"choices":[{"delta":{"content":"Hi"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n']);
  });
  expect(await client.complete(input)).toBe('Hi');
  expect(calls).toBe(2);
});

it('streams only visible content, handling split SSE frames and usage-only events', async () => {
  const chunks: string[] = [];
  const client = createTokenRouter(config(), async (_url, init) => {
    expect(JSON.parse(String(init?.body)).stream_options).toEqual({ include_usage: true });
    return sse([': heartbeat\r\n\r\ndata: {"choices":[{"delta":{"reasoning_content":"private"}}]}\r\n\r\n',
      'data: {"choices":[{"delta":{"content":"Hel', 'lo"}}]}\r\n\r\n',
      'data: {"choices":[{"finish_reason":"stop"}]}\r\n\r\ndata: {"choices":[],"usage":{"total_tokens":23}}\r\n\r\ndata: [DONE]\r\n\r\n']);
  });
  expect(await client.complete({ ...input, onDelta: (s) => chunks.push(s) })).toBe('Hello');
  expect(chunks).toEqual(['Hello']);
});

it('never retries a broken stream after content has been published', async () => {
  let calls = 0;
  let partial = '';
  const client = createTokenRouter(config(), async () => {
    calls++;
    return sse(['data: {"choices":[{"delta":{"content":"partial"}}]}\n\n']);
  });
  await expect(client.complete({ ...input, onDelta: (s) => { partial += s; } })).rejects.toMatchObject({ code: 'AI_INTERRUPTED' });
  expect(partial).toBe('partial');
  expect(calls).toBe(1);
});

it('queues FIFO, rejects an identical in-flight request, and removes an aborted queued request', async () => {
  let calls = 0;
  let release!: (r: Response) => void;
  const client = createTokenRouter(config({ AI_STREAM: 'false', AI_MAX_CONCURRENT_REQUESTS: '1' }), async () => {
    if (++calls === 1) return new Promise<Response>((r) => { release = r; });
    return completion();
  });
  const first = client.complete({ ...input, scope: 'same' });
  await expect(client.complete({ ...input, scope: 'same' })).rejects.toMatchObject({ code: 'AI_DUPLICATE' });
  const abort = new AbortController();
  const second = client.complete({ ...input, user: 'second', signal: abort.signal });
  const third = client.complete({ ...input, user: 'third' });
  expect(calls).toBe(1);
  abort.abort();
  await expect(second).rejects.toMatchObject({ code: 'AI_CANCELLED' });
  release(completion());
  await expect(first).resolves.toBe('Hello');
  await expect(third).resolves.toBe('Hello');
  expect(calls).toBe(2);
});

it('applies the overall timeout to in-flight fetch, without retrying after the deadline', async () => {
  let calls = 0;
  const client = createTokenRouter(config({ AI_TIMEOUT_MS: '100' }), async (_url, init) => {
    calls++;
    return new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true }));
  });
  await expect(client.complete(input)).rejects.toMatchObject({ code: 'AI_TIMEOUT' });
  expect(calls).toBe(1);
});

it('keeps recent complete turns, obeys the context budget, and disables history when configured', () => {
  const history = [
    { role: 'assistant' as const, content: 'orphan' },
    { role: 'user' as const, content: 'older' }, { role: 'assistant' as const, content: 'x'.repeat(900) },
    { role: 'user' as const, content: 'recent' }, { role: 'assistant' as const, content: 'recent response' },
    { role: 'user' as const, content: 'unanswered' },
  ];
  const conf = config({ AI_MAX_CONTEXT_TOKENS: '512', AI_MAX_OUTPUT_TOKENS: '128' });
  expect(selectMessages(conf, { ...input, history }).messages.map((m) => m.content)).toEqual([system, 'recent', 'recent response', user]);
  expect(selectMessages({ ...conf, memory: false }, { ...input, history }).messages.map((m) => m.content)).toEqual([system, user]);
  expect(() => selectMessages(conf, { ...input, user: 'x'.repeat(600) })).toThrow(/context limit/i);
});

describe('Copilot Markdown wire format', () => {
  it('never emits marker or metadata, including when the separator is split across chunks', () => {
    let answer = '';
    const reply = new MarkdownReply((delta) => { answer += delta; });
    reply.push('**Hi**\n<<<SIMU');
    reply.push('VERSE_META>>>\n{"followUpQuestions":["Why?"]}');
    expect(reply.finish()).toEqual({ answer: '**Hi**', followUpQuestions: ['Why?'], uncertainty: undefined });
    expect(answer.trim()).toBe('**Hi**');
  });
  it('preserves visible partial output but reports truncation instead of declaring success', () => {
    let text = '';
    const reply = new MarkdownReply((delta) => { text += delta; });
    reply.push('x'.repeat(8001));
    expect(text).toHaveLength(8000);
    expect(() => reply.finish()).toThrow(/output limit/);
  });
  it('keeps the answer if optional metadata is missing or invalid', () => {
    const reply = new MarkdownReply();
    reply.push('A lesson\n<<<SIMUVERSE_META>>>\nnot JSON');
    expect(reply.finish().answer).toBe('A lesson');
  });
});
