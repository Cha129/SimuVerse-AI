import { defineConfig, type ProxyOptions } from 'vite';
import { ServerResponse } from 'node:http';
import react from '@vitejs/plugin-react';
import { parse } from 'dotenv';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function createApiProxy(target: string): ProxyOptions {
  return {
    target,
    configure(proxy) {
      proxy.on('proxyReq', (upstream, _req, res: ServerResponse) => {
        const abort = () => { if (!res.writableFinished) upstream.destroy(); };
        if (res.destroyed) abort();
        else res.once('close', abort);
      });
      proxy.on('error', (error: NodeJS.ErrnoException, _req, res) => {
        if (!(res instanceof ServerResponse) || res.destroyed || res.writableEnded) return;
        if (res.headersSent) { res.destroy(); return; }
        if (['ECONNREFUSED', 'EHOSTUNREACH', 'ENOTFOUND'].includes(error.code ?? '')) {
          res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ code: 'DEV_API_OFFLINE', error: 'The local API server could not be reached.' }));
        }
      });
    },
  };
}

export default defineConfig(() => {
  const file = resolve('.env');
  const env = existsSync(file) ? parse(readFileSync(file)) : {};
  const setting = (name: string, fallback: string) => (process.env[name] ?? env[name])?.trim() || fallback;
  const host = setting('HOST', '127.0.0.1');
  const targetHost = host === '0.0.0.0' ? '127.0.0.1' : host === '::' ? '[::1]' : host.includes(':') ? `[${host}]` : host;
  const proxy = { '/api': createApiProxy(`http://${targetHost}:${setting('PORT', '3000')}`) };
  return {
    plugins: [react()],
    // No environment variables are exported to browser code by Vite.
    envPrefix: [],
    server: { port: 5173, strictPort: true, proxy },
    preview: { port: 4173, strictPort: true, proxy },
    build: { outDir: 'dist', sourcemap: false },
  };
});
