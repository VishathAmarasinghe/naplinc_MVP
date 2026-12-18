/** From-scratch post generation request (aligned with backend `parseTextPostIntakeBody`). */
export type TextPostGenerationPayload = {
  idea: string;
  topic: string;
  tone: string;
  length: string;
  contentStyle: string;
  audience?: string[];
  locale: string;
  emojiPolicy: string;
  hashtagPolicy: string;
  goal?: string;
  mustInclude?: string[];
  mustAvoid?: string[];
  cta?: string;
  /** Post template flows */
  source?: string;
  templateId?: string;
  templateFields?: Record<string, unknown>;
};

export type PostGenerationCreateResponse = {
  runId: string;
  status: string;
  normalized: unknown;
  brief: unknown;
  draft: unknown;
  final: {
    postText: string;
    hookLine: string;
    ctaLine: string;
    variants?: string[];
  };
  validation: { ok: boolean; issues: string[] };
};

/** Summarized row from GET …/post-generation-runs (list endpoint). */
export type PostGenerationRunListItemDTO = {
  id: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  createdAt: string;
  updatedAt: string;
  snippet: string;
  headline: string | null;
  canOpenPreview: boolean;
  errorPreview: string | null;
};

export type PostGenerationRunListResponseDTO = {
  runs: PostGenerationRunListItemDTO[];
};

/** PATCH …/post-generation-runs/:runId — autosave draft body */
export type PostGenerationDraftSaveResponseDTO = {
  savedAt: string;
};

export type PostQualityConfidence = 'high' | 'medium' | 'low';

export type PostQualityMetricDTO = {
  metricId: string;
  title: string;
  score: number | null;
  naReason: string | null;
  summary: string;
  strengths: string[];
  improvements: string[];
  confidence: PostQualityConfidence;
};

export type PostQualityReviewDTO = {
  schemaVersion: number;
  reviewedAt: string;
  model: string;
  postTextSha256: string;
  rollupMethod: string;
  weightsNote: string;
  overallScore: number;
  overallSummary: string;
  metrics: PostQualityMetricDTO[];
};

/** Full persisted run from GET …/post-generation-runs/:runId. */
export type PostGenerationSavedRunDTO = {
  id: string;
  status: string;
  intake?: unknown;
  normalized?: unknown;
  brief?: unknown;
  draft?: unknown;
  final?: unknown;
  validation?: unknown;
  postQualityReview?: PostQualityReviewDTO | null;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
};
