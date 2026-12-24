import type {
  AiMode,
  CopilotReply,
  Difficulty,
  ExperimentConfig,
  ImageAnalysisConfig,
  ParameterValues,
  SimulationResult,
} from '../simulations/types';
import type { RegisteredSimulation } from '../simulations/registry';
import { demoCopilot, generateDemoExperiment } from './demoAi';

export interface AiStatus {
  mode: AiMode;
  configured: boolean;
  reachable: boolean;
  model: string | null;
  imageAnalysis: boolean;
  simulationCount?: number;
  reason?: string;
}

export interface GenerateResult {
  mode: AiMode;
  config: ExperimentConfig;
  warning?: string;
}

export interface CopilotResult {
  mode: AiMode;
  reply: CopilotReply;
  warning?: string;
}

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(message: string, code = 'API_ERROR', status = 0) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

const OFFLINE_WARNING =
  'The API server could not be reached, so this result was produced entirely in your browser by the offline deterministic Demo Mode.';

async function requestJson<T>(path: string, init: RequestInit, timeoutMs: number): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : 'Error';
    if (name === 'TimeoutError' || name === 'AbortError') {
      throw new ApiError('The server took too long to respond. Please try again.', 'TIMEOUT');
    }
    throw new ApiError('Could not reach the SimuVerse API server.', 'NETWORK');
  }
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const obj = (payload ?? {}) as { error?: string; code?: string };
    throw new ApiError(obj.error || `Request failed with HTTP ${response.status}.`, obj.code || 'HTTP_ERROR', response.status);
  }
  return payload as T;
}

export async function fetchAiStatus(): Promise<AiStatus> {
  try {
    const status = await requestJson<AiStatus>('/api/status', { method: 'GET' }, 6000);
    return { ...status, reachable: true };
  } catch (error) {
    return {
      mode: 'demo',
      configured: false,
      reachable: false,
      model: null,
      imageAnalysis: false,
      reason:
        error instanceof ApiError && error.code === 'TIMEOUT'
          ? 'The API server did not respond in time.'
          : 'The API server is not reachable, so SimuVerse AI is running in in-browser offline Demo Mode.',
    };
  }
}

export async function generateExperiment(payload: {
  prompt: string;
  subject?: string;
  difficulty?: Difficulty;
}): Promise<GenerateResult> {
  try {
    return await requestJson<GenerateResult>('/api/generate', { method: 'POST', body: JSON.stringify(payload) }, 50000);
  } catch (error) {
    if (error instanceof ApiError && error.code === 'NETWORK') {
      return {
        mode: 'demo',
        config: generateDemoExperiment(payload),
        warning: OFFLINE_WARNING,
      };
    }
    throw error;
  }
}

export async function requestCopilot(payload: {
  meta: RegisteredSimulation;
  params: ParameterValues;
  result: SimulationResult;
  question: string;
  action?: string;
  difficulty: Difficulty;
}): Promise<CopilotResult> {
  const { meta, params, result } = payload;
  try {
    return await requestJson<CopilotResult>(
      '/api/copilot',
      {
        method: 'POST',
        body: JSON.stringify({
          simulationId: meta.id,
          params,
          question: payload.question,
          action: payload.action,
          difficulty: payload.difficulty,
        }),
      },
      50000,
    );
  } catch (error) {
    if (error instanceof ApiError && error.code === 'NETWORK') {
      return {
        mode: 'demo',
        reply: demoCopilot(meta, params, result, payload.difficulty, payload.action, payload.question),
        warning: OFFLINE_WARNING,
      };
    }
    throw error;
  }
}

export async function analyzeTextbookImage(payload: {
  imageBase64: string;
  mimeType: string;
  note?: string;
}): Promise<{ mode: AiMode; config: ImageAnalysisConfig }> {
  return requestJson<{ mode: AiMode; config: ImageAnalysisConfig }>(
    '/api/analyze-image',
    { method: 'POST', body: JSON.stringify(payload) },
    65000,
  );
}
