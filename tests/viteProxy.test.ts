import { createServer as httpServer } from 'node:http';
import { createServer as viteServer } from 'vite';
import { expect, it } from 'vitest';
import { createApiProxy } from '../vite.config';

const address = (server: { address(): unknown }) => `http://127.0.0.1:${(server.address() as { port: number }).port}`;
async function setup() {
  let received!: () => void;
  let cancelled!: () => void;
  const request = new Promise<void>((resolve) => { received = resolve; });
  const closed = new Promise<void>((resolve) => { cancelled = resolve; });
  const api = httpServer((req, res) => {
    if (req.url?.includes('after')) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write('data: {"type":"delta","text":"first"}\n\n');
    }
    req.resume();
    req.once('end', received);
    res.once('close', cancelled);
  });
  await new Promise<void>((resolve) => api.listen(0, '127.0.0.1', resolve));
  const target = address(api);
  const vite = await viteServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] },
    logLevel: 'silent', server: { host: '127.0.0.1', ws: false, proxy: { '/api': createApiProxy(target) } } });
  await vite.listen(0);
  const closeApi = () => new Promise<void>((resolve) => { api.close(() => resolve()); api.closeAllConnections(); });
  return { base: address(vite.httpServer!), request, closed, closeApi, close: async () => { await closeApi(); await vite.close(); } };
}

it.each(['before', 'after'])('forwards a disconnect through Vite %s the first bytes', async (stage) => {
  const harness = await setup();
  try {
    const abort = new AbortController();
    const pending = fetch(`${harness.base}/api/${stage}`, { method: 'POST', body: '{}', signal: abort.signal });
    void pending.catch(() => undefined);
    await harness.request;
    if (stage === 'after') {
      const res = await pending;
      const reader = res.body!.getReader();
      expect(new TextDecoder().decode((await reader.read()).value)).toContain('first');
    }
    abort.abort();
    if (stage === 'before') await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    await Promise.race([harness.closed, new Promise((_, reject) => setTimeout(() => reject(new Error('Upstream disconnect not received')), 1500).unref())]);
  } finally { await harness.close(); }
});

it('marks an unavailable Vite API target without masking a structured API error', async () => {
  const harness = await setup();
  try {
    await harness.closeApi();
    const response = await fetch(`${harness.base}/api/generate`, { method: 'POST', body: '{}' });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: 'DEV_API_OFFLINE' });
  } finally { await harness.close(); }
});