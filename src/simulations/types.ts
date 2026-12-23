export type CategoryId =
  | 'physics'
  | 'mathematics'
  | 'artificial-intelligence'
  | 'computer-science'
  | 'chemistry';

export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export type ParamValue = number | string;
export type ParameterValues = Record<string, ParamValue>;

export type ParamKind = 'slider' | 'number' | 'select' | 'text' | 'matrix';

export interface ParamOption {
  label: string;
  value: number | string;
}

export interface ParamSpec {
  key: string;
  label: string;
  description: string;
  kind: ParamKind;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  integer?: boolean;
  default: ParamValue;
  options?: ParamOption[];
  /** Hide the control unless this predicate is satisfied. */
  visibleWhen?: (params: ParameterValues) => boolean;
  /** Decimal places used when formatting the value in controls. */
  precision?: number;
  /** Maximum length for text inputs. */
  maxLength?: number;
  /** Optional short helper shown next to a derived value. */
  derived?: (params: ParameterValues) => string;
}

export interface Preset {
  id: string;
  label: string;
  description?: string;
  values: Partial<ParameterValues>;
}

export interface Measurement {
  label: string;
  value: string;
  unit?: string;
  hint?: string;
  tone?: 'accent' | 'violet' | 'success' | 'warning' | 'neutral';
}

export interface SeriesPoint {
  x: number;
  y: number;
}

export interface GraphSeries {
  name: string;
  color: string;
  dashed?: boolean;
  data: SeriesPoint[];
}

export interface GraphSpec {
  id: string;
  title: string;
  description?: string;
  xLabel: string;
  yLabel: string;
  series: GraphSeries[];
  referenceX?: number;
  referenceLabel?: string;
  yCap?: number;
  /** Tick formatting hints. */
  xUnit?: string;
  yUnit?: string;
}

export interface Formula {
  label: string;
  latex: string;
  note?: string;
}

export interface Misconception {
  myth: string;
  truth: string;
}

export interface LearningContent {
  overview: string;
  objectives: string[];
  assumptions: string[];
  formulas: Formula[];
  misconceptions: Misconception[];
  realWorld: string[];
  challenge: string;
  predictionQuestion: string;
}

export interface SimulationResult {
  measurements: Measurement[];
  graphs: GraphSpec[];
  summary: string;
  valid: boolean;
  issues?: string[];
  /** Playback length in simulation seconds (or progress units) for the animation. */
  duration: number;
  /** Engine-specific computed data consumed by the canvas renderer. */
  data?: unknown;
}

export interface CompareConfig {
  enabled: boolean;
  aLabel: string;
  bLabel: string;
  defaultB: Partial<ParameterValues>;
  note?: string;
}

export interface SimulationMeta {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  tagline: string;
  category: CategoryId;
  difficulty: Difficulty;
  tags: string[];
  icon: string;
  parameters: ParamSpec[];
  presets: Preset[];
  defaultParams: ParameterValues;
  /** 'time' shows physical seconds, 'progress' shows a percentage run, 'static' updates instantly. */
  playbackMode: 'time' | 'progress' | 'static';
  /** Fraction of the run used for the small preview in the library. */
  previewAt?: number;
  compare: CompareConfig;
  learning: LearningContent;
  compute: (params: ParameterValues) => SimulationResult;
  /** Extra validation after generic type/range validation (e.g. expression syntax). */
  postValidate?: (params: ParameterValues) => string[];
}

export interface ExperimentConfig {
  status: 'supported' | 'unsupported';
  simulationId: string | null;
  title: string;
  description: string;
  parameters: ParameterValues;
  difficulty: Difficulty;
  learningObjectives: string[];
  predictionQuestion: string;
  caveats?: string[];
  suggestions?: Array<{ simulationId: string; title: string; reason: string }>;
  notes?: string[];
}

export interface CopilotReply {
  answer: string;
  followUpQuestions: string[];
  uncertainty?: string;
}

export interface ImageAnalysisConfig extends ExperimentConfig {
  concept: string;
  extractedInfo: string;
  confidence: 'low' | 'medium' | 'high';
  caveats: string[];
}

export type AiMode = 'live' | 'demo';
