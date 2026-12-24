import { z } from 'zod';
import type { CopilotReply } from '../src/simulations/types';
import {
  buildCopilotSystemPrompt,
  buildCopilotUserPrompt,
  buildGenerateSystemPrompt,
  buildImageSystemPrompt,
  buildImageUserPrompt,
  type CopilotPromptInput,
} from './prompts';

const DEFAULT_MODEL = 'gemini-2.5-flash';
const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

export interface GeminiEnv {
  apiKey: string;
  model: string;
}

/** Reads server-side configuration. No secret ever leaves the server. */
export function readGeminiEnv(): GeminiEnv | null {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) return null;
  const model = (process.env.GEMINI_MODEL ?? '').trim() || DEFAULT_MODEL;
  return { apiKey, model };
}

export function modelName(): string {
  return (process.env.GEMINI_MODEL ?? '').trim() || DEFAULT_MODEL;
}

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

interface GeminiCallOptions {
  system: string;
  parts: GeminiPart[];
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}

/**
 * Calls Gemini's generateContent REST endpoint with JSON output mode and
 * returns the concatenated text of the first candidate.
 */
async function callGemini(env: GeminiEnv, options: GeminiCallOptions): Promise<string> {
  const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(env.model)}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: options.system }] },
    contents: [{ role: 'user', parts: options.parts }],
    generationConfig: {
      temperature: options.temperature ?? 0.2,
      topP: 0.9,
      maxOutputTokens: options.maxOutputTokens ?? 1400,
      responseMimeType: 'application/json',
    },
    safetySettings: [],
  };
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(options.timeoutMs ?? 40000),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : 'Error';
    throw new Error(`Gemini request failed before a response was received (${name}).`);
  }
  if (!response.ok) {
    let detail = '';
    try {
      const data = (await response.json()) as { error?: { message?: string; status?: string } };
      detail = data.error?.status ?? '';
    } catch {
      detail = '';
    }
    // Never include the API key, request body or image data in an error.
    throw new Error(`Gemini request failed with HTTP ${response.status}${detail ? ` (${detail})` : ''}.`);
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error('Gemini returned a non-JSON response.');
  }
  const candidates = (data as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }> }).candidates;
  const candidate = candidates?.[0];
  const text = (candidate?.content?.parts ?? []).map((part) => part?.text ?? '').join('');
  if (!text.trim()) {
    throw new Error(`Gemini returned no text${candidate?.finishReason ? ` (finish reason: ${candidate.finishReason})` : ''}.`);
  }
  return text;
}

/** Extracts the first JSON object from a model response, tolerating code fences. */
export function parseJsonObject(text: string): unknown {
  let cleaned = text.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const first = cleaned.indexOf('{');
  const last = cleaned.lastIndexOf('}');
  if (first < 0 || last <= first) throw new Error('Model response did not contain a JSON object.');
  const candidate = cleaned.slice(first, last + 1);
  try {
    return JSON.parse(candidate);
  } catch {
    throw new Error('Model response contained invalid JSON.');
  }
}

/** Returns an untrusted JSON draft; the caller must run Zod + parameter validation. */
export async function geminiGenerateExperiment(
  env: GeminiEnv,
  input: { prompt: string; subject?: string; difficulty?: string },
): Promise<unknown> {
  const context = [
    `User request: ${input.prompt}`,
    input.subject && input.subject !== 'any' ? `Selected subject (guidance only): ${input.subject}` : '',
    input.difficulty ? `Requested difficulty: ${input.difficulty}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const text = await callGemini(env, {
    system: buildGenerateSystemPrompt(),
    parts: [{ text: context }],
    temperature: 0.15,
    maxOutputTokens: 1300,
  });
  return parseJsonObject(text);
}

const copilotReplySchema = z.object({
  answer: z.string().min(1).max(8000),
  followUpQuestions: z.array(z.string().min(1).max(240)).max(5).optional().default([]),
  uncertainty: z.string().max(800).optional().default(''),
});

export async function geminiCopilot(env: GeminiEnv, input: CopilotPromptInput): Promise<CopilotReply> {
  const text = await callGemini(env, {
    system: buildCopilotSystemPrompt(),
    parts: [{ text: buildCopilotUserPrompt(input) }],
    temperature: 0.3,
    maxOutputTokens: 1200,
  });
  const parsed = copilotReplySchema.safeParse(parseJsonObject(text));
  if (!parsed.success) throw new Error('Copilot response did not match the expected reply schema.');
  return {
    answer: parsed.data.answer.trim(),
    followUpQuestions: parsed.data.followUpQuestions.map((q) => q.trim()).filter(Boolean).slice(0, 3),
    uncertainty: parsed.data.uncertainty?.trim() || undefined,
  };
}

/** Returns an untrusted JSON draft from an image; the caller validates it. */
export async function geminiAnalyzeImage(
  env: GeminiEnv,
  image: { base64: string; mimeType: string },
  note?: string,
): Promise<unknown> {
  const text = await callGemini(env, {
    system: buildImageSystemPrompt(),
    parts: [
      { text: buildImageUserPrompt(note) },
      { inlineData: { mimeType: image.mimeType, data: image.base64 } },
    ],
    temperature: 0.1,
    maxOutputTokens: 1500,
    timeoutMs: 60000,
  });
  return parseJsonObject(text);
}
