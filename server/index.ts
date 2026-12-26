import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { getSimulation, simulations } from '../src/simulations/registry';
import { validateParams } from '../src/lib/validation';
import { finalizeAiDraft, finalizeImageDraft, parseAiDraft } from '../src/lib/aiConfig';
import { demoCopilot, generateDemoExperiment } from '../src/lib/demoAi';
import {
  geminiAnalyzeImage,
  geminiCopilot,
  geminiGenerateExperiment,
  modelName,
  readGeminiEnv,
} from './gemini';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
app.use(express.json({ limit: '8mb' }));

/* ----------------------------- rate limiting ----------------------------- */

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 60;
const buckets = new Map<string, number[]>();

function aiRateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const recent = (buckets.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS) {
    res.status(429).json({ error: 'Too many AI requests. Please wait a few minutes and try again.', code: 'RATE_LIMITED' });
    return;
  }
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 5000) {
    for (const [ip, times] of buckets) {
      if (!times.some((t) => now - t < WINDOW_MS)) buckets.delete(ip);
    }
  }
  next();
}

/* --------------------------------- schemas -------------------------------- */

const difficultySchema = z.enum(['beginner', 'intermediate', 'advanced']);
const subjectSchema = z.enum(['any', 'physics', 'mathematics', 'artificial-intelligence', 'computer-science', 'chemistry']);

const generateSchema = z.object({
  prompt: z.string().trim().min(3, 'Describe the experiment in at least a few words.').max(2000, 'Prompt is too long (maximum 2000 characters).'),
  subject: subjectSchema.optional(),
  difficulty: difficultySchema.optional(),
});

const copilotSchema = z.object({
  simulationId: z.string().min(1).max(64),
  params: z.record(z.unknown()).optional(),
  question: z.string().max(1200).optional().default(''),
  action: z.string().max(32).optional(),
  difficulty: difficultySchema.optional(),
});

const imageSchema = z.object({
  imageBase64: z.string().min(20, 'Image data is missing.').max(7_500_000, 'Image is too large. The limit is 4 MB.'),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  note: z.string().max(500).optional(),
});

function firstZodMessage(error: z.ZodError): string {
  const issue = error.issues[0];
  return issue ? (issue.path.length ? `${String(issue.path[0])}: ${issue.message}` : issue.message) : 'Invalid request.';
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error';
}

/* --------------------------------- status --------------------------------- */

app.get('/api/status', (_req, res) => {
  const env = readGeminiEnv();
  res.json({
    mode: env ? 'live' : 'demo',
    configured: Boolean(env),
    reachable: true,
    model: env ? env.model : modelName(),
    imageAnalysis: Boolean(env),
    simulationCount: simulations.length,
  });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

/* -------------------------------- generate -------------------------------- */

app.post('/api/generate', aiRateLimit, async (req, res) => {
  const parsed = generateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: firstZodMessage(parsed.error), code: 'INVALID_REQUEST' });
    return;
  }
  const { prompt, subject, difficulty } = parsed.data;
  const env = readGeminiEnv();
  if (!env) {
    res.json({ mode: 'demo', config: generateDemoExperiment({ prompt, subject, difficulty }) });
    return;
  }
  try {
    const raw = await geminiGenerateExperiment(env, { prompt, subject, difficulty });
    const draft = parseAiDraft(raw);
    const config = finalizeAiDraft(draft, difficulty ?? 'intermediate');
    res.json({ mode: 'live', config });
  } catch (error) {
    console.error(`[generate] Live AI failed: ${errorMessage(error)}`);
    res.json({
      mode: 'demo',
      config: generateDemoExperiment({ prompt, subject, difficulty }),
      warning:
        'Live AI was unavailable or returned an unusable response. This configuration comes from the offline deterministic matcher and is clearly labelled as Demo Mode.',
    });
  }
});

/* --------------------------------- copilot -------------------------------- */

app.post('/api/copilot', aiRateLimit, async (req, res) => {
  const parsed = copilotSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: firstZodMessage(parsed.error), code: 'INVALID_REQUEST' });
    return;
  }
  const meta = getSimulation(parsed.data.simulationId);
  if (!meta) {
    res.status(404).json({ error: 'Unknown simulation identifier.', code: 'UNKNOWN_SIMULATION' });
    return;
  }
  const validation = validateParams(meta, parsed.data.params ?? {});
  if (!validation.success) {
    res.status(400).json({ error: `Invalid parameters: ${validation.errors.join('; ')}`, code: 'INVALID_PARAMETERS' });
    return;
  }
  const params = validation.data;
  let result;
  try {
    result = meta.compute(params);
  } catch (error) {
    res.status(422).json({ error: `The simulation engine rejected these parameters: ${errorMessage(error)}`, code: 'ENGINE_ERROR' });
    return;
  }
  const difficulty = parsed.data.difficulty ?? meta.difficulty;
  const question = parsed.data.question.trim();
  const action = parsed.data.action;
  const env = readGeminiEnv();
  if (!env) {
    const reply = demoCopilot(meta, params, result, difficulty, action, question);
    res.json({ mode: 'demo', reply });
    return;
  }
  try {
    const reply = await geminiCopilot(env, { meta, params, result, difficulty, question, action });
    res.json({ mode: 'live', reply });
  } catch (error) {
    console.error(`[copilot] Live AI failed: ${errorMessage(error)}`);
    const reply = demoCopilot(meta, params, result, difficulty, action, question);
    res.json({
      mode: 'demo',
      reply,
      warning: 'Live AI was unavailable. This reply was generated by the offline deterministic Copilot using the verified measurements.',
    });
  }
});

/* ------------------------------ image analysis ----------------------------- */

const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

app.post('/api/analyze-image', aiRateLimit, async (req, res) => {
  const env = readGeminiEnv();
  if (!env) {
    res.status(503).json({
      error:
        'Image analysis needs Live AI mode. Add a server-side GEMINI_API_KEY, or describe the experiment in words using the prompt studio and the offline demo matcher.',
      code: 'LIVE_REQUIRED',
    });
    return;
  }
  const parsed = imageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: firstZodMessage(parsed.error), code: 'INVALID_REQUEST' });
    return;
  }
  if (!ALLOWED_MIME.has(parsed.data.mimeType)) {
    res.status(400).json({ error: 'Unsupported image type. Use PNG, JPEG, WebP or GIF.', code: 'INVALID_IMAGE_TYPE' });
    return;
  }
  const base64 = parsed.data.imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    res.status(400).json({ error: 'Image data is not valid base64.', code: 'INVALID_IMAGE_DATA' });
    return;
  }
  const bytes = Buffer.from(base64, 'base64').length;
  if (bytes === 0) {
    res.status(400).json({ error: 'The uploaded image is empty.', code: 'EMPTY_IMAGE' });
    return;
  }
  if (bytes > MAX_IMAGE_BYTES) {
    res.status(413).json({ error: 'Image is larger than 4 MB. Please upload a smaller file.', code: 'IMAGE_TOO_LARGE' });
    return;
  }
  try {
    const raw = await geminiAnalyzeImage(env, { base64, mimeType: parsed.data.mimeType }, parsed.data.note);
    const draft = parseAiDraft(raw);
    const config = finalizeImageDraft(draft, 'intermediate');
    res.json({ mode: 'live', config });
  } catch (error) {
    // Never log the image, its base64 data or any user note.
    console.error(`[analyze-image] Live AI failed: ${errorMessage(error)}`);
    res.status(502).json({
      error: 'The image could not be analysed by the live AI service right now. Please try again, or describe the experiment in words.',
      code: 'AI_UNAVAILABLE',
    });
  }
});

/* -------------------------- production static files ------------------------ */

const distDir = path.resolve(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { maxAge: '1h', index: false }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
});

// Error handler: body-parser failures, payload limits and unexpected errors.
app.use((error: unknown, req: Request, res: Response, _next: NextFunction) => {
  const err = error as { type?: string; status?: number; message?: string };
  if (err?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Request body is too large. The limit is 8 MB.', code: 'PAYLOAD_TOO_LARGE' });
    return;
  }
  if (err instanceof SyntaxError || err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Request body must be valid JSON.', code: 'INVALID_JSON' });
    return;
  }
  console.error(`[server] Unhandled error on ${req.method} ${req.path}: ${errorMessage(error)}`);
  res.status(500).json({ error: 'An unexpected server error occurred.', code: 'SERVER_ERROR' });
});

const PORT = Number(process.env.PORT) || 8787;
app.listen(PORT, () => {
  const env = readGeminiEnv();
  console.log(`SimuVerse AI server listening on http://localhost:${PORT}`);
  console.log(env ? `AI mode: live (model: ${env.model})` : 'AI mode: offline Demo Mode (no GEMINI_API_KEY configured)');
});
