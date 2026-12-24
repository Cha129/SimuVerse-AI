import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { getSimulation, simulations } from '../src/simulations/registry';
import { validateParams } from '../src/lib/validation';
import { finalizeAiDraft, parseAiDraft } from '../src/lib/aiConfig';
import { demoCopilot, generateDemoExperiment } from '../src/lib/demoAi';
import type { Config } from './config';
import { AiError, MarkdownReply, createTokenRouter, parseJsonObject } from './tokenrouter';
import { buildCopilotSystemPrompt, buildCopilotUserPrompt, buildGenerateSystemPrompt } from './prompts';

const distDir = fileURLToPath(new URL('../dist', import.meta.url));
const difficulty = z.enum(['beginner', 'intermediate', 'advanced']);
const generateSchema = z.object({
  prompt: z.string().trim().min(3, 'Describe the experiment in at least a few words.').max(2000),
  subject: z.enum(['any', 'physics', 'mathematics', 'artificial-intelligence', 'computer-science', 'chemistry']).optional(),
  difficulty: difficulty.optional(),
}).strict();
const historyMessage = z.discriminatedUnion('role', [
  z.object({ role: z.literal('user'), content: z.string().trim().min(1).max(1200) }).strict(),
  z.object({ role: z.literal('assistant'), content: z.string().trim().min(1).max(8000) }).strict(),
]);
const copilotSchema = z.object({
  simulationId: z.string().min(1).max(64),
  params: z.record(z.string().max(64), z.union([z.string().max(200), z.number()])).optional(),
  question: z.string().trim().max(1200).optional().default(''),
  action: z.enum(['explain', 'math', 'predict', 'graph', 'suggest', 'quiz', 'misconceptions', 'real-world']).optional(),
  difficulty: difficulty.optional(),
  history: z.array(historyMessage).max(100).optional(),
}).strict().refine((input) => input.question || input.action, { path: ['question'], message: 'Enter a question or choose an action.' });

function errorResponse(res: Response, status: number, code: string, error: string) {
  res.status(status).json({ error, code });
}

function invalidRequest(res: Response, error: z.ZodError) {
  const issue = error.issues[0];
  const field = String(issue?.path[0] ?? '');
  return errorResponse(res, 400, 'INVALID_REQUEST', field ? `Invalid ${field}: ${issue.message}` : 'Invalid request fields.');
}

const requestScope = (req: Request) => req.ip ?? req.socket.remoteAddress ?? 'unknown';

function createRateLimiter(config: Config) {
  const buckets = new Map<string, { count: number; until: number }>();
  let nextCleanup = 0;
  return (req: Request, res: Response, next: NextFunction) => {
    if (!config.rateLimit) return next();
    const now = Date.now();
    if (now >= nextCleanup) {
      for (const [ip, bucket] of buckets) if (bucket.until <= now) buckets.delete(ip);
      nextCleanup = now + config.rateWindowMs;
    }
    const key = requestScope(req);
    let bucket = buckets.get(key);
    if (!bucket || bucket.until <= now) {
      if (!bucket && buckets.size >= 5000) {
        for (const [ip, entry] of buckets) if (entry.until <= now) buckets.delete(ip);
        if (buckets.size >= 5000) {
          res.setHeader('Retry-After', Math.ceil(config.rateWindowMs / 1000));
          return errorResponse(res, 429, 'RATE_LIMITED', 'Too many active clients. Please try again shortly.');
        }
      }
      bucket = { count: 0, until: now + config.rateWindowMs };
      buckets.set(key, bucket);
    }
    if (bucket.count >= config.rateMax) {
      res.setHeader('Retry-After', Math.ceil((bucket.until - now) / 1000));
      return errorResponse(res, 429, 'RATE_LIMITED', 'Too many AI requests. Please wait and try again.');
    }
    bucket.count++;
    next();
  };
}

function disconnectSignal(res: Response) {
  const controller = new AbortController();
  const close = () => { if (!res.writableFinished) controller.abort(); };
  res.once('close', close);
  if (res.destroyed) controller.abort();
  return { signal: controller.signal, dispose: () => res.off('close', close) };
}

function jsonOnly(req: Request, res: Response, next: NextFunction) {
  if (!req.is('application/json')) return errorResponse(res, 415, 'INVALID_CONTENT_TYPE', 'Use application/json.');
  next();
}

export function createApp(config: Config, fetcher: typeof fetch = fetch) {
  const app = express();
  const canWarn = ['warn', 'info', 'debug'].includes(config.logLevel);
  const logger = config.logLevel === 'debug' || (config.debug && canWarn);
  const client = createTokenRouter(config, fetcher, logger ? (usage) => {
    const counts = [usage.prompt_tokens, usage.completion_tokens, usage.total_tokens].filter(Number.isSafeInteger);
    if (counts.length) console.info('[ai] usage counts:', counts.join('/'));
  } : undefined);
  const logFailure = (code: string) => { if (canWarn && code !== 'AI_CANCELLED') console.warn(`[ai] ${code}`); };
  const rateLimit = createRateLimiter(config);
  const json = express.json({ limit: '768kb', inflate: false });
  const live = Boolean(config.apiKey);
  const generateSystem = buildGenerateSystemPrompt();
  const copilotSystem = buildCopilotSystemPrompt();

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.vary('Origin');
    const origin = req.get('Origin');
    if (origin && !config.origins.has(origin)) return errorResponse(res, 403, 'ORIGIN_DENIED', 'This browser origin is not allowed.');
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
      res.setHeader('Access-Control-Expose-Headers', 'Retry-After');
    }
    if (req.method === 'OPTIONS') { res.sendStatus(204); return; }
    next();
  });

  app.get('/api/status', (_req, res) => {
    res.json({
      mode: live ? 'live' : 'demo', configured: live, reachable: true, model: live ? config.model : null,
      imageAnalysis: false, simulationCount: simulations.length, stream: config.stream,
      timeoutMs: config.timeoutMs, historyLimit: live && config.memory ? config.historyLimit : 0,
    });
  });
  app.get('/api/health', (_req, res) => { res.json({ ok: true }); });

  const failAi = (res: Response, error: unknown, streamError?: (error: AiError) => void) => {
    const safe = error instanceof AiError ? error : new AiError('AI_INVALID_OUTPUT');
    logFailure(safe.code);
    if (res.destroyed || res.writableEnded) return;
    if (res.headersSent) { streamError?.(safe); res.end(); return; }
    if (safe.retryAfterMs !== undefined) res.setHeader('Retry-After', Math.ceil(safe.retryAfterMs / 1000));
    errorResponse(res, safe.status, safe.code, safe.message);
  };

  app.post('/api/generate', rateLimit, jsonOnly, json, async (req, res) => {
    const parsed = generateSchema.safeParse(req.body);
    if (!parsed.success) { invalidRequest(res, parsed.error); return; }
    const input = parsed.data;
    if (!live) { res.json({ mode: 'demo', config: generateDemoExperiment(input) }); return; }
    const user = [`User request: ${input.prompt}`, input.subject && input.subject !== 'any' && `Subject guidance: ${input.subject}`,
      input.difficulty && `Requested difficulty: ${input.difficulty}`].filter(Boolean).join('\n');
    const { signal, dispose } = disconnectSignal(res);
    try {
      const output = await client.complete({ system: generateSystem, user, scope: requestScope(req), signal });
      const draft = parseAiDraft(parseJsonObject(output));
      const experiment = finalizeAiDraft(draft, input.difficulty ?? 'intermediate');
      if (!signal.aborted) res.json({ mode: 'live', config: experiment });
    } catch (error) { failAi(res, error); } finally { dispose(); }
  });

  app.post('/api/copilot', rateLimit, jsonOnly, json, async (req, res) => {
    const parsed = copilotSchema.safeParse(req.body);
    if (!parsed.success) { invalidRequest(res, parsed.error); return; }
    const meta = getSimulation(parsed.data.simulationId);
    if (!meta) { errorResponse(res, 404, 'UNKNOWN_SIMULATION', 'Unknown simulation identifier.'); return; }
    const validation = validateParams(meta, parsed.data.params ?? {});
    if (!validation.success) { errorResponse(res, 400, 'INVALID_PARAMETERS', `Invalid parameters: ${validation.errors.join('; ')}`); return; }
    const params = validation.data;
    let result;
    try { result = meta.compute(params); } catch { errorResponse(res, 422, 'ENGINE_ERROR', 'The simulation could not run with these parameters.'); return; }
    const { action, question, history } = parsed.data;
    const level = parsed.data.difficulty ?? meta.difficulty;
    if (!live) { res.json({ mode: 'demo', reply: demoCopilot(meta, params, result, level, action, question) }); return; }
    const { signal, dispose } = disconnectSignal(res);
    const stream = config.stream && res.req.accepts(['application/json', 'text/event-stream']) === 'text/event-stream';
    function event(payload: object) {
      if (signal.aborted || res.destroyed) return;
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders();
      }
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
    const reply = new MarkdownReply(stream ? (text) => event({ type: 'delta', text }) : undefined);
    try {
      await client.complete({ system: copilotSystem, user: buildCopilotUserPrompt({ meta, params, result, difficulty: level, question, action }),
        scope: requestScope(req), signal, history, onDelta: (text) => reply.push(text) });
      const response = { mode: 'live', reply: reply.finish() };
      if (signal.aborted) return;
      if (stream) { event({ type: 'done', result: response }); res.end(); } else res.json(response);
    } catch (error) { failAi(res, error, (safe) => event({ type: 'error', error: safe.message, code: safe.code })); } finally { dispose(); }
  });

  // The free model is text-only: reject before reading any image data.
  app.post('/api/analyze-image', (_req, res) => {
    errorResponse(res, 415, 'IMAGE_UNSUPPORTED', 'The configured free model accepts text only. Describe the diagram or transcribe its labels and equations in the Prompt Studio.');
  });

  app.use('/api', (_req, res) => { errorResponse(res, 404, 'NOT_FOUND', 'API endpoint not found.'); });
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { maxAge: '1h', index: false, dotfiles: 'deny' }));
    app.get(/.*/, (req, res, next) => {
      if (path.extname(req.path)) { next(); return; }
      res.sendFile(path.join(distDir, 'index.html'), { maxAge: 0 });
    });
  }
  app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) { next(error); return; }
    const err = error as { type?: string; status?: number };
    if (err?.type === 'entity.too.large') return errorResponse(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large. The limit is 768 KB.');
    if (err?.type === 'encoding.unsupported' || err?.type === 'charset.unsupported') return errorResponse(res, 415, 'INVALID_ENCODING', 'Use uncompressed UTF-8 JSON.');
    if (err?.status === 400) return errorResponse(res, 400, 'INVALID_JSON', 'Request body must be valid JSON.');
    if (config.logLevel !== 'silent') console.error('[server] UNHANDLED_ERROR');
    return errorResponse(res, 500, 'SERVER_ERROR', 'An unexpected server error occurred.');
  });
  return app;
}
