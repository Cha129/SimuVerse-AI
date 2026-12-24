import { BlockList, isIP } from 'node:net';

export const FREE_MODEL = 'deepseek/deepseek-v4.1-flash-1214-free';
const OFFICIAL_BASE = 'https://api.tokenrouter.com/v1';

export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  const get = (name: string) => env[name]?.trim() || undefined;
  const invalid = (name: string, rule: string): never => { throw new Error(`${name}: ${rule}`); };
  const bool = (name: string, fallback: boolean) => {
    const value = get(name);
    if (value === undefined) return fallback;
    if (value !== 'true' && value !== 'false') return invalid(name, 'use true or false');
    return value === 'true';
  };
  const number = (name: string, fallback: number, min: number, max: number, integer = true) => {
    const raw = get(name);
    if (raw === undefined) return fallback;
    const value = Number(raw);
    if (!/^\d+(?:\.\d+)?$/.test(raw) || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
      return invalid(name, `expected ${integer ? 'an integer' : 'a number'} between ${min} and ${max}`);
    }
    return value;
  };

  if ((get('AI_PROVIDER') ?? 'tokenrouter') !== 'tokenrouter') invalid('AI_PROVIDER', 'only tokenrouter is supported');
  if (!bool('AI_FREE_ONLY', true)) invalid('AI_FREE_ONLY', 'must be true');
  for (const name of ['AI_ALLOW_PAID_MODELS', 'AI_FALLBACK_ENABLED', 'LOG_API_KEYS', 'LOG_USER_MESSAGES']) {
    if (bool(name, false)) invalid(name, 'must be false');
  }
  const apiKey = get('OPENAI_API_KEY');
  if (apiKey && !/^[!-~]+$/.test(apiKey)) invalid('OPENAI_API_KEY', 'expected a single printable credential without whitespace');
  const baseUrl = get('OPENAI_BASE_URL')?.replace(/\/$/, '');
  if ((apiKey || baseUrl) && baseUrl !== OFFICIAL_BASE) invalid('OPENAI_BASE_URL', `must be ${OFFICIAL_BASE} when configured`);
  const model = get('OPENAI_MODEL');
  if ((apiKey || model) && model !== FREE_MODEL) invalid('OPENAI_MODEL', 'must be the explicitly allowlisted free model');
  const modelName = get('AI_MODEL_NAME');
  if (modelName && modelName !== model) invalid('AI_MODEL_NAME', 'must match OPENAI_MODEL');

  const nodeEnv = get('NODE_ENV') ?? 'development';
  if (!['development', 'production', 'test'].includes(nodeEnv)) invalid('NODE_ENV', 'expected development, production or test');
  const host = get('HOST') ?? '127.0.0.1';
  if (!/^[a-zA-Z0-9.:-]+$/.test(host)) invalid('HOST', 'expected a hostname or IP address');
  const port = number('PORT', 3000, 1, 65535);
  const origins = new Set<string>();
  for (const origin of get('CORS_ORIGIN')?.split(',') ?? []) {
    const value = origin.trim();
    let url: URL;
    try { url = new URL(value); } catch { return invalid('CORS_ORIGIN', 'expected comma-separated HTTP(S) origins'); }
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== value) invalid('CORS_ORIGIN', 'expected exact HTTP(S) origins without paths or wildcards');
    origins.add(value);
  }
  if (nodeEnv !== 'production') {
    for (const name of ['localhost', '127.0.0.1']) {
      origins.add(`http://${name}:${port}`);
      origins.add(`http://${name}:5173`);
      origins.add(`http://${name}:4173`);
    }
  }
  if (nodeEnv === 'production' && origins.size === 0) invalid('CORS_ORIGIN', 'set the exact public browser origin in production');
  const proxyPeers = new BlockList();
  for (const raw of get('TRUST_PROXY_IPS')?.split(',') ?? []) {
    const address = raw.trim();
    const family = isIP(address);
    if (!family) invalid('TRUST_PROXY_IPS', 'expected comma-separated exact proxy IP addresses');
    proxyPeers.addAddress(address, family === 4 ? 'ipv4' : 'ipv6');
  }
  const trustProxy = (address: string, hop: number) => {
    const family = isIP(address);
    return hop === 0 && family !== 0 && proxyPeers.check(address, family === 4 ? 'ipv4' : 'ipv6');
  };
  const logLevel = get('LOG_LEVEL') ?? 'info';
  if (!['silent', 'error', 'warn', 'info', 'debug'].includes(logLevel)) invalid('LOG_LEVEL', 'expected silent, error, warn, info or debug');
  const maxContextTokens = number('AI_MAX_CONTEXT_TOKENS', 32768, 512, 1000000);
  const maxOutputTokens = number('AI_MAX_OUTPUT_TOKENS', 8192, 64, 131072);
  if (maxContextTokens <= maxOutputTokens) invalid('AI_MAX_CONTEXT_TOKENS', 'must exceed AI_MAX_OUTPUT_TOKENS');
  const systemPrompt = get('AI_SYSTEM_PROMPT') ?? '';
  if (systemPrompt.length > 4000) invalid('AI_SYSTEM_PROMPT', 'maximum 4000 characters');

  return {
    apiKey, baseUrl, model, host, port, origins, trustProxy, nodeEnv, logLevel, systemPrompt, maxContextTokens, maxOutputTokens,
    debug: bool('DEBUG', false),
    temperature: number('AI_TEMPERATURE', 0.7, 0, 2, false),
    topP: number('AI_TOP_P', 0.95, 0, 1, false),
    stream: bool('AI_STREAM', true), includeUsage: bool('AI_INCLUDE_USAGE', true),
    timeoutMs: number('AI_TIMEOUT_MS', 120000, 100, 600000),
    maxRetries: number('AI_MAX_RETRIES', 2, 0, 5), retryDelayMs: number('AI_RETRY_DELAY_MS', 2000, 10, 30000),
    exponentialBackoff: bool('AI_EXPONENTIAL_BACKOFF', true), maxConcurrent: number('AI_MAX_CONCURRENT_REQUESTS', 2, 1, 32),
    rateLimit: bool('RATE_LIMIT_ENABLED', true), rateWindowMs: number('RATE_LIMIT_WINDOW_MS', 60000, 100, 3600000),
    rateMax: number('RATE_LIMIT_MAX_REQUESTS', 10, 1, 1000),
    memory: bool('AI_MEMORY_ENABLED', true), historyLimit: number('AI_MAX_HISTORY_MESSAGES', 30, 0, 100),
  };
}
export type Config = ReturnType<typeof readConfig>;
