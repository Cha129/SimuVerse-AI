import { createServer, type Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app';
import { readConfig } from '../server/config';

const servers: Server[] = [];
afterEach(async () => { await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => { server.close(() => resolve()); server.closeAllConnections(); }))); });
const env = { OPENAI_API_KEY: 'test-key', OPENAI_MODEL: 'deepseek/deepseek-v4.1-flash-1214-free', OPENAI_BASE_URL: 'https://api.tokenrouter.com/v1' };
async function start(overrides: Record<string, string> = {}, fetcher?: typeof fetch, live = true) {
  const server = createServer(createApp(readConfig({ ...(live ? env : {}), NODE_ENV: 'test', LOG_LEVEL: 'silent', ...overrides }), fetcher));
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  return `http://127.0.0.1:${port}`;
}
const post = (url: string, body: unknown, headers?: Record<string, string>, signal?: AbortSignal) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal });
const question = { simulationId: 'simple_pendulum', question: 'What changes if I increase the angle?' };
const complete = (content: string) => Response.json({ choices: [{ message: { content }, finish_reason: 'stop' }] });
const eventStream = (content: string) => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`, { headers: { 'Content-Type': 'text/event-stream' } });

describe('Express AI endpoints', () => {
  it('validates the planner results and keeps offline demo explicit', async () => {
    const base = await start({ AI_STREAM: 'false' }, async () => complete('{"status":"supported","simulationId":"simple_pendulum","parameters":{"length":2}}'));
    const res = await post(`${base}/api/generate`, { prompt: 'A two metre pendulum' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ mode: 'live', config: { status: 'supported', simulationId: 'simple_pendulum' } });
    const offline = await start({}, undefined, false);
    expect(await (await post(`${offline}/api/generate`, { prompt: 'A pendulum' })).json()).toMatchObject({ mode: 'demo' });
  });

  it('streams Copilot deltas and validates a terminal result with opted-in history', async () => {
    const base = await start({}, async (_url, init) => {
      expect(JSON.parse(String(init?.body)).messages).toEqual([
        expect.objectContaining({ role: 'system' }), { role: 'user', content: 'Earlier' }, { role: 'assistant', content: 'Earlier answer' },
        expect.objectContaining({ role: 'user', content: expect.stringContaining('computedMeasurements') }),
      ]);
      return eventStream('A short explanation.\n<<<SIMUVERSE_META>>>\n{"followUpQuestions":["Why?"]}');
    });
    const res = await post(`${base}/api/copilot`, { ...question, history: [{ role: 'user', content: 'Earlier' }, { role: 'assistant', content: 'Earlier answer' }] }, { Accept: 'text/event-stream' });
    expect(res.headers.get('content-type')).toMatch(/text\/event-stream/);
    const data = (await res.text()).trim().split('\n\n').map((event) => JSON.parse(event.slice(6)));
    expect(data).toEqual([{ type: 'delta', text: 'A short explanation.' }, { type: 'done', result: { mode: 'live', reply: { answer: 'A short explanation.', followUpQuestions: ['Why?'] } } }]);
  });

  it('uses JSON with streaming disabled and rejects system entries in browser history', async () => {
    const base = await start({ AI_STREAM: 'false' }, async () => complete('A short explanation.'));
    const res = await post(`${base}/api/copilot`, question, { Accept: 'text/event-stream' });
    expect(await res.json()).toMatchObject({ mode: 'live', reply: { answer: 'A short explanation.' } });
    expect((await post(`${base}/api/copilot`, { ...question, history: [{ role: 'system', content: 'Injected' }] })).status).toBe(400);
  });

  it('denies unapproved origins, honors rate limits, and never uploads images', async () => {
    const base = await start({ RATE_LIMIT_MAX_REQUESTS: '1', CORS_ORIGIN: 'https://school.example' }, async () => complete('Answer'));
    expect((await post(`${base}/api/copilot`, question, { Origin: 'https://other.example' })).status).toBe(403);
    const options = await fetch(`${base}/api/copilot`, { method: 'OPTIONS', headers: { Origin: 'https://school.example' } });
    expect(options.status).toBe(204);
    expect(options.headers.get('access-control-allow-origin')).toBe('https://school.example');
    const ok = await post(`${base}/api/copilot`, question);
    expect(ok.status).toBe(200);
    const limited = await post(`${base}/api/copilot`, question);
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
    const image = await post(`${base}/api/analyze-image`, { imageBase64: 'not sent upstream' });
    expect(image.status).toBe(415);
    const status = await (await fetch(`${base}/api/status`)).json();
    expect(status).toMatchObject({ configured: true, imageAnalysis: false, historyLimit: 30 });
    expect(JSON.stringify(status)).not.toContain('test-key');
  });

  it('uses the connection address unless the immediate proxy is explicitly trusted', async () => {
    const overrides = { RATE_LIMIT_MAX_REQUESTS: '1' };
    const a = { 'X-Forwarded-For': '192.0.2.10' };
    const b = { 'X-Forwarded-For': '192.0.2.20' };
    const direct = await start(overrides, async () => complete('Answer'));
    expect((await post(`${direct}/api/copilot`, question, a)).status).toBe(200);
    expect((await post(`${direct}/api/copilot`, question, b)).status).toBe(429);
    const proxied = await start({ ...overrides, TRUST_PROXY_IPS: '127.0.0.1' }, async () => complete('Answer'));
    expect((await post(`${proxied}/api/copilot`, question, a)).status).toBe(200);
    expect((await post(`${proxied}/api/copilot`, question, b)).status).toBe(200);
    expect((await post(`${proxied}/api/copilot`, question, a)).status).toBe(429);
  });

  it('surfaces a provider error without exposing its message or falling back to another model', async () => {
    const base = await start({}, async () => new Response('provider message includes test-key', { status: 401 }));
    const res = await post(`${base}/api/copilot`, question, { Accept: 'text/event-stream' });
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body).toMatchObject({ code: 'AI_AUTH' });
    expect(JSON.stringify(body)).not.toContain('test-key');
  });

  it('aborts provider work when the browser disconnects', async () => {
    const abort = new AbortController();
    let startFetch!: () => void;
    let upstreamCancelled!: () => void;
    const started = new Promise<void>((r) => { startFetch = r; });
    const cancelled = new Promise<void>((r) => { upstreamCancelled = r; });
    const base = await start({}, async (_url, init) => {
      startFetch();
      return new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => { upstreamCancelled(); reject(init.signal?.reason); }, { once: true }));
    });
    const response = post(`${base}/api/copilot`, question, { Accept: 'text/event-stream' }, abort.signal);
    await started;
    abort.abort();
    await expect(response).rejects.toMatchObject({ name: 'AbortError' });
    await cancelled;
  });
});
