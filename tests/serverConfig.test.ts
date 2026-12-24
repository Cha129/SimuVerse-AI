import { describe, expect, it } from 'vitest';
import { FREE_MODEL, readConfig } from '../server/config';

const live = {
  OPENAI_API_KEY: 'test-credential', OPENAI_BASE_URL: 'https://api.tokenrouter.com/v1/',
  OPENAI_MODEL: 'deepseek/deepseek-v4.1-flash-1214-free',
};

describe('server startup configuration', () => {
  it('supports explicit local demo without credentials', () => {
    expect(readConfig({}).apiKey).toBeUndefined();
  });
  it('loads the configured free model and typed controls from the environment', () => {
    expect(readConfig({ ...live, PORT: '3000', AI_STREAM: 'false', AI_TEMPERATURE: '0.7' })).toMatchObject({
      baseUrl: 'https://api.tokenrouter.com/v1', model: FREE_MODEL, port: 3000, stream: false, temperature: 0.7,
    });
  });
  it('requires a canonical browser origin in production', () => {
    expect(() => readConfig({ NODE_ENV: 'production' })).toThrow(/CORS_ORIGIN/);
    expect(() => readConfig({ NODE_ENV: 'production', CORS_ORIGIN: 'https://lab.example' })).not.toThrow();
  });
  it.each([
    ['OPENAI_MODEL', 'deepseek/deepseek-v4.1-flash-1214'], ['AI_MODEL_NAME', 'different'],
    ['OPENAI_BASE_URL', 'https://api.tokenrouter.com.example/v1'], ['AI_PROVIDER', 'other'],
    ['AI_FREE_ONLY', 'false'], ['AI_ALLOW_PAID_MODELS', 'true'], ['AI_FALLBACK_ENABLED', 'true'],
    ['AI_TIMEOUT_MS', 'NaN'], ['PORT', '0'], ['AI_STREAM', 'yes'], ['LOG_API_KEYS', 'true'],
    ['LOG_USER_MESSAGES', 'true'], ['CORS_ORIGIN', '*'], ['AI_MAX_CONTEXT_TOKENS', '256'],
  ])('fails closed and does not echo the credential: %s', (name, value) => {
    expect(() => readConfig({ ...live, [name]: value })).toThrow(new RegExp(name));
    expect(() => readConfig({ ...live, [name]: value })).not.toThrow(/test-credential/);
  });
});
