import { z } from 'zod';
import type { ParamSpec, ParameterValues, SimulationMeta, ParamValue } from '../simulations/types';

type MetaForSchema = Pick<SimulationMeta, 'parameters' | 'defaultParams' | 'postValidate'>;

function numberField(spec: ParamSpec) {
  let schema = z.number({ error: 'must be a number' });
  if (spec.min !== undefined) schema = schema.min(spec.min, `must be at least ${spec.min}`);
  if (spec.max !== undefined) schema = schema.max(spec.max, `must be at most ${spec.max}`);
  if (spec.integer) schema = schema.int('must be an integer');
  return z.preprocess((value) => {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed === '') return Number.NaN;
      return Number(trimmed);
    }
    return value;
  }, schema);
}

function selectField(spec: ParamSpec): z.ZodType<ParamValue> {
  const options = spec.options ?? [];
  return z.preprocess(
    (value) => {
      const match = options.find(
        (option) =>
          String(option.value) === String(value) ||
          option.label.toLowerCase() === String(value ?? '').trim().toLowerCase(),
      );
      return match ? match.value : value;
    },
    z.union([z.string(), z.number()]).refine(
      (value) => options.some((option) => String(option.value) === String(value)),
      `must be one of: ${options.map((o) => String(o.value)).join(', ')}`,
    ),
  );
}

function textField(spec: ParamSpec): z.ZodType<ParamValue> {
  return z.preprocess(
    (value) => (typeof value === 'string' ? value.trim() : value === null || value === undefined ? '' : String(value)),
    z.string().min(1, 'must not be empty').max(spec.maxLength ?? 200, `must be at most ${spec.maxLength ?? 200} characters`),
  );
}

function fieldSchema(spec: ParamSpec): z.ZodType<ParamValue> {
  if (spec.kind === 'select') return selectField(spec);
  if (spec.kind === 'text') return textField(spec);
  return numberField(spec);
}

function formatIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const field = issue.path.length > 0 ? String(issue.path[0]) : '';
    return field ? `${field}: ${issue.message}` : issue.message;
  });
}

/**
 * Builds the Zod schema for a simulation from its parameter specifications.
 * Unknown keys are stripped; numeric strings are coerced; cross-field checks
 * from postValidate run after the field-level validation.
 */
export function buildParamSchema(meta: MetaForSchema): z.ZodType<ParameterValues> {
  const shape: Record<string, z.ZodType<ParamValue>> = {};
  for (const spec of meta.parameters) shape[spec.key] = fieldSchema(spec);
  return z
    .object(shape)
    .superRefine((values, ctx) => {
      if (!meta.postValidate) return;
      const issues = meta.postValidate(values);
      for (const message of issues) ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    }) as unknown as z.ZodType<ParameterValues>;
}

function mergeWithDefaults(meta: MetaForSchema, input: unknown): ParameterValues {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const merged: Record<string, unknown> = { ...meta.defaultParams };
  for (const spec of meta.parameters) {
    if (Object.prototype.hasOwnProperty.call(source, spec.key) && source[spec.key] !== undefined) {
      merged[spec.key] = source[spec.key];
    }
  }
  return merged as ParameterValues;
}

export type ValidationResult =
  | { success: true; data: ParameterValues; errors: [] }
  | { success: false; errors: string[] };

export function validateParams(meta: MetaForSchema, input: unknown): ValidationResult {
  const schema = buildParamSchema(meta);
  const merged = mergeWithDefaults(meta, input);
  const parsed = schema.safeParse(merged);
  if (parsed.success) return { success: true, data: parsed.data, errors: [] };
  const errors = formatIssues(parsed.error).map((message) => {
    const [key] = message.split(':');
    const spec = meta.parameters.find((p) => p.key === key);
    return spec ? `${spec.label}: ${message.slice(key.length + 1).trim()}` : message;
  });
  return { success: false, errors };
}

export interface SanitizeResult {
  params: ParameterValues;
  caveats: string[];
  /** True when at least one supplied value or cross-field check needed repair. */
  repaired: boolean;
}

/**
 * Coerces an untrusted parameter object (e.g. from an AI response) into a valid
 * configuration. Invalid individual values fall back to defaults and produce a
 * human-readable caveat; never silently keeps an out-of-range value.
 */
export function sanitizeParams(meta: MetaForSchema, input: unknown): SanitizeResult {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const caveats: string[] = [];
  let repaired = false;
  const candidate: ParameterValues = { ...meta.defaultParams };
  for (const spec of meta.parameters) {
    if (!Object.prototype.hasOwnProperty.call(source, spec.key) || source[spec.key] === undefined) continue;
    const schema = fieldSchema(spec);
    const parsed = schema.safeParse(source[spec.key]);
    if (parsed.success) {
      candidate[spec.key] = parsed.data as ParamValue;
    } else {
      const first = parsed.error.issues[0];
      const reason = first ? first.message : 'invalid value';
      caveats.push(`${spec.label} ${reason}; the default (${String(meta.defaultParams[spec.key])}${spec.unit ? ' ' + spec.unit : ''}) was used instead.`);
      repaired = true;
    }
  }
  const schema = buildParamSchema(meta);
  const parsedAll = schema.safeParse(candidate);
  if (parsedAll.success) {
    return { params: parsedAll.data, caveats, repaired };
  }
  // Cross-field failure: try the pure defaults. If the defaults themselves fail, the meta is misconfigured.
  const fallback = schema.safeParse(meta.defaultParams);
  if (!fallback.success) {
    throw new Error(`Simulation defaults failed validation: ${formatIssues(fallback.error).join('; ')}`);
  }
  const messages = formatIssues(parsedAll.error);
  caveats.push(`The parameter combination was inconsistent (${messages.join('; ')}); the default experiment was restored.`);
  return { params: fallback.data, caveats, repaired: true };
}

export function paramsEqual(a: ParameterValues, b: ParameterValues): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

export function clampNumber(value: number, min?: number, max?: number): number {
  let result = value;
  if (min !== undefined) result = Math.max(min, result);
  if (max !== undefined) result = Math.min(max, result);
  return result;
}

export function formatParamValue(spec: ParamSpec, value: ParamValue): string {
  if (typeof value !== 'number') return String(value);
  const digits = spec.precision ?? (spec.integer ? 0 : 2);
  if (spec.integer) return String(Math.round(value));
  return value.toFixed(digits);
}

/** Coerce a single user-typed value for a control, returning null when unusable. */
export function coerceControlValue(spec: ParamSpec, raw: string): ParamValue | null {
  if (spec.kind === 'select') {
    const match = (spec.options ?? []).find((o) => String(o.value) === raw || o.label === raw);
    return match ? match.value : null;
  }
  if (spec.kind === 'text') return raw;
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return null;
  const clamped = clampNumber(value, spec.min, spec.max);
  return spec.integer ? Math.round(clamped) : clamped;
}
