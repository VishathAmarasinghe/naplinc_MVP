import crypto from 'crypto';
import { z } from 'zod';
import {
  POST_QUALITY_METRICS,
  POST_QUALITY_METRIC_IDS,
  POST_QUALITY_SCHEMA_VERSION,
  type PostQualityMetricId,
} from './postGeneration.qualityReview.constants';

export type PostQualityConfidence = 'high' | 'medium' | 'low';

/** Single metric row returned to clients and persisted. */
export type PostQualityMetricRow = {
  metricId: PostQualityMetricId;
  title: string;
  score: number | null;
  naReason: string | null;
  summary: string;
  strengths: string[];
  improvements: string[];
  confidence: PostQualityConfidence;
};

/** Persisted JSON shape on `PostGenerationRun.postQualityReview`. */
export type PostQualityReviewPersisted = {
  schemaVersion: number;
  reviewedAt: string;
  model: string;
  postTextSha256: string;
  rollupMethod: 'mean_numeric_scores_v1';
  weightsNote: string;
  overallScore: number;
  overallSummary: string;
  metrics: PostQualityMetricRow[];
};

const metricIdSchema = z.enum(
  POST_QUALITY_METRIC_IDS as unknown as [PostQualityMetricId, ...PostQualityMetricId[]]
);

/** Raw LLM structured output (titles omitted — server assigns canonical titles). */
export const postQualityLlmMetricSchema = z.object({
  metricId: metricIdSchema,
  score: z.number().int().min(0).max(10).nullable(),
  naReason: z.string().nullable().optional(),
  summary: z.string().min(1),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  confidence: z.enum(['high', 'medium', 'low']),
});

export const postQualityLlmOutputSchema = z.object({
  overallSummary: z.string().min(1),
  metrics: z.array(postQualityLlmMetricSchema).length(POST_QUALITY_METRICS.length),
});

export type PostQualityLlmOutput = z.infer<typeof postQualityLlmOutputSchema>;

export function sha256Utf8(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function isMetricId(v: string): v is PostQualityMetricId {
  return (POST_QUALITY_METRIC_IDS as readonly string[]).includes(v);
}

/**
 * Mean of numeric metric scores (exclude null / n/a). Rounded to one decimal.
 * Documented default rollup until product defines weights.
 */
export function computeOverallScoreNumeric(metrics: PostQualityMetricRow[]): number {
  const nums = metrics.map((m) => m.score).filter((s): s is number => s !== null && Number.isFinite(s));
  if (nums.length === 0) return 0;
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  return Math.round(mean * 10) / 10;
}

function clampBullets(arr: unknown, max: number): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((x): x is string => typeof x === 'string')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, max);
}

function normalizeNa(
  score: number | null,
  naReason: string | null
): { score: number | null; naReason: string | null } {
  if (score === null) {
    const reason = naReason?.trim() || 'Marked not applicable by reviewer.';
    return { score: null, naReason: reason };
  }
  return { score, naReason: null };
}

/**
 * Validates LLM output: exactly one row per canonical metric, scores aligned with n/a rules.
 */
export function normalizeLlmQualityReview(
  raw: unknown,
  meta: { model: string; postTextSha256: string }
): PostQualityReviewPersisted {
  const parsed = postQualityLlmOutputSchema.parse(raw);

  const byId = new Map<PostQualityMetricId, z.infer<typeof postQualityLlmMetricSchema>>();
  for (const row of parsed.metrics) {
    if (byId.has(row.metricId)) {
      throw new Error(`Duplicate metricId in quality review: ${row.metricId}`);
    }
    byId.set(row.metricId, row);
  }

  const metrics: PostQualityMetricRow[] = POST_QUALITY_METRICS.map((def) => {
    const row = byId.get(def.id);
    if (!row) {
      throw new Error(`Missing metric in quality review: ${def.id}`);
    }
    const naReasonRaw =
      row.naReason === undefined || row.naReason === null ? null : String(row.naReason).trim() || null;
    const score = row.score;
    if (score !== null && naReasonRaw) {
      throw new Error(`Metric ${def.id}: cannot have both score and naReason`);
    }
    const norm = normalizeNa(score, naReasonRaw);
    return {
      metricId: def.id,
      title: def.title,
      score: norm.score,
      naReason: norm.naReason,
      summary: row.summary.trim(),
      strengths: clampBullets(row.strengths, 4),
      improvements: clampBullets(row.improvements, 4),
      confidence: row.confidence,
    };
  });

  const overallScore = computeOverallScoreNumeric(metrics);

  return {
    schemaVersion: POST_QUALITY_SCHEMA_VERSION,
    reviewedAt: new Date().toISOString(),
    model: meta.model,
    postTextSha256: meta.postTextSha256,
    rollupMethod: 'mean_numeric_scores_v1',
    weightsNote: 'Equal mean over numeric metrics (null excluded).',
    overallScore,
    overallSummary: parsed.overallSummary.trim(),
    metrics,
  };
}

export function parseQualityReviewFromDb(json: unknown): PostQualityReviewPersisted | null {
  if (json == null) return null;
  if (typeof json !== 'object') return null;
  const o = json as Record<string, unknown>;
  if (o.schemaVersion !== POST_QUALITY_SCHEMA_VERSION) return null;
  if (!Array.isArray(o.metrics)) return null;
  for (const m of o.metrics) {
    if (!m || typeof m !== 'object') return null;
    const row = m as Record<string, unknown>;
    const id = row.metricId;
    if (typeof id !== 'string' || !isMetricId(id)) return null;
  }
  return json as PostQualityReviewPersisted;
}
