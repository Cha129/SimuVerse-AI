import { z } from 'zod';
import type {
  Difficulty,
  ExperimentConfig,
  ImageAnalysisConfig,
  ParameterValues,
  SimulationMeta,
} from '../simulations/types';
import { getSimulation, simulations } from '../simulations/registry';
import { sanitizeParams } from './validation';

/**
 * Loose shape of the JSON draft returned by the AI. Every field is optional
 * except status so that partial (but useful) answers can still be repaired.
 */
export const aiDraftSchema = z
  .object({
    status: z.enum(['supported', 'unsupported']),
    simulationId: z.string().max(64).nullable().optional(),
    title: z.string().max(200).optional(),
    description: z.string().max(900).optional(),
    parameters: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).optional(),
    difficulty: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
    learningObjectives: z.array(z.string().max(300)).max(6).optional(),
    predictionQuestion: z.string().max(400).optional(),
    explanation: z.string().max(1000).optional(),
    caveats: z.array(z.string().max(350)).max(6).optional(),
    notes: z.array(z.string().max(350)).max(5).optional(),
    suggestions: z
      .array(
        z.object({
          simulationId: z.string().max(64),
          title: z.string().max(120).optional(),
          reason: z.string().max(260).optional(),
        }),
      )
      .max(4)
      .optional(),
    concept: z.string().max(200).optional(),
    extractedInfo: z.string().max(1200).optional(),
    confidence: z.enum(['low', 'medium', 'high']).optional(),
  })
  .passthrough();

export type AiDraft = z.infer<typeof aiDraftSchema>;

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function normaliseDifficulty(value: unknown, fallback: Difficulty): Difficulty {
  return value === 'beginner' || value === 'intermediate' || value === 'advanced' ? value : fallback;
}

function buildUnsupportedConfig(
  draft: Partial<AiDraft>,
  difficulty: Difficulty,
  reason?: string,
): ExperimentConfig {
  const suggestions: NonNullable<ExperimentConfig['suggestions']> = [];
  const seen = new Set<string>();
  for (const suggestion of draft.suggestions ?? []) {
    const sim = getSimulation(suggestion.simulationId);
    if (!sim || seen.has(sim.id)) continue;
    seen.add(sim.id);
    suggestions.push({
      simulationId: sim.id,
      title: sim.title,
      reason: cleanText(suggestion.reason, 200) || sim.tagline,
    });
    if (suggestions.length >= 4) break;
  }
  if (suggestions.length < 3) {
    for (const sim of simulations) {
      if (seen.has(sim.id)) continue;
      seen.add(sim.id);
      suggestions.push({ simulationId: sim.id, title: sim.title, reason: sim.tagline });
      if (suggestions.length >= 3) break;
    }
  }
  return {
    status: 'unsupported',
    simulationId: null,
    title: cleanText(draft.title, 140) || 'That simulation is not available yet',
    description:
      cleanText(draft.description, 600) ||
      reason ||
      'SimuVerse AI does not currently include an implemented simulation for that request. No substitute experiment has been loaded. Explore the available laboratories below or describe a related experiment that one of them supports.',
    parameters: {},
    difficulty,
    learningObjectives: [],
    predictionQuestion: '',
    caveats: (draft.caveats ?? []).map((c) => cleanText(c, 280)).filter(Boolean).slice(0, 4),
    suggestions,
    notes: ['No unsupported experiment was simulated or silently substituted.'],
  };
}

export function defaultLearningObjectives(meta: SimulationMeta, limit = 4): string[] {
  return meta.learning.objectives.slice(0, limit);
}

/**
 * Turns a validated AI draft into a safe ExperimentConfig:
 *  - only registry simulation ids are accepted;
 *  - parameters are sanitised and missing values fall back to defaults;
 *  - unsupported requests keep their explanation and only suggest real labs.
 */
export function finalizeAiDraft(draft: AiDraft, fallbackDifficulty: Difficulty = 'intermediate'): ExperimentConfig {
  const difficulty = normaliseDifficulty(draft.difficulty, fallbackDifficulty);
  if (draft.status !== 'supported') {
    return buildUnsupportedConfig(draft, difficulty);
  }
  const meta = getSimulation(draft.simulationId ?? undefined);
  if (!meta) {
    return buildUnsupportedConfig(
      {
        ...draft,
        title: 'That simulation is not available yet',
        description: `The experiment planner proposed "${cleanText(draft.simulationId ?? 'an unknown lab', 60)}", which is not one of the implemented SimuVerse laboratories. No substitute simulation was loaded.`,
      },
      difficulty,
      undefined,
    );
  }
  const sanitized = sanitizeParams(meta, draft.parameters ?? {});
  const suppliedKeys = Object.keys(draft.parameters ?? {});
  const knownKeys = new Set(meta.parameters.map((p) => p.key));
  const ignoredKeys = suppliedKeys.filter((key) => !knownKeys.has(key));
  const caveats = [
    ...(draft.caveats ?? []).map((c) => cleanText(c, 280)).filter(Boolean),
    ...sanitized.caveats,
  ];
  if (ignoredKeys.length > 0) {
    caveats.push(`Unrecognised parameter${ignoredKeys.length === 1 ? '' : 's'} ignored: ${ignoredKeys.slice(0, 4).join(', ')}.`);
  }
  const objectives = (draft.learningObjectives ?? []).map((o) => cleanText(o, 220)).filter(Boolean).slice(0, 5);
  const title = cleanText(draft.title, 140) || meta.title;
  const description = cleanText(draft.description, 700) || meta.description;
  const predictionQuestion = cleanText(draft.predictionQuestion, 320) || meta.learning.predictionQuestion;
  return {
    status: 'supported',
    simulationId: meta.id,
    title,
    description,
    parameters: sanitized.params,
    difficulty,
    learningObjectives: objectives.length > 0 ? objectives : defaultLearningObjectives(meta, 3),
    predictionQuestion,
    caveats: caveats.slice(0, 6),
    notes: (draft.notes ?? []).map((n) => cleanText(n, 280)).filter(Boolean).slice(0, 4),
  };
}

/** Finalises an image-analysis draft, preserving its concept and confidence fields. */
export function finalizeImageDraft(
  draft: AiDraft,
  fallbackDifficulty: Difficulty = 'intermediate',
): ImageAnalysisConfig {
  const base = finalizeAiDraft(draft, fallbackDifficulty);
  const concept = cleanText(draft.concept, 160) || base.title;
  const extractedInfo =
    cleanText(draft.extractedInfo, 1000) ||
    'The model did not return a readable summary of the mathematical information in the image. Check the proposed experiment carefully before launching it.';
  const confidence: ImageAnalysisConfig['confidence'] =
    draft.confidence === 'low' || draft.confidence === 'medium' || draft.confidence === 'high'
      ? draft.confidence
      : 'low';
  const imageCaveats = [...(base.caveats ?? [])];
  if (confidence === 'low') {
    imageCaveats.push('Image interpretation has low confidence. Confirm or correct the extracted information and parameters before relying on the experiment.');
  }
  if (base.status === 'supported' && draft.confidence !== 'high') {
    imageCaveats.push('Check that the proposed simulation and parameter values match the diagram before launching.');
  }
  return {
    ...base,
    concept,
    extractedInfo,
    confidence,
    caveats: imageCaveats.slice(0, 8),
  };
}

/** Validate an untrusted draft object with Zod before finalisation. */
export function parseAiDraft(raw: unknown): AiDraft {
  return aiDraftSchema.parse(raw);
}

/** Summarises the implemented registry for the offline matcher and tests. */
export function supportedSimulationIds(): string[] {
  return simulations.map((sim) => sim.id);
}

export type { ParameterValues };
