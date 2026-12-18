import type { PostGenerationSavedRunDTO, PostQualityReviewDTO } from '@/services/postGenerationTypes';

export type SavedRunPreviewState = {
  runId: string;
  initialPostText: string;
  validation: { ok: boolean; issues: string[] };
  initialQualityReview?: PostQualityReviewDTO | null;
};

function coerceStoredQualityReview(raw: unknown): PostQualityReviewDTO | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (o.schemaVersion !== 1) return null;
  if (!Array.isArray(o.metrics)) return null;
  return raw as PostQualityReviewDTO;
}

export function previewFromSavedRun(run: PostGenerationSavedRunDTO): SavedRunPreviewState | null {
  const f = run.final as Record<string, unknown> | undefined | null;
  const postText = typeof f?.postText === 'string' ? f.postText.trim() : '';
  if (!postText || run.status !== 'COMPLETED') return null;

  const validationRaw = run.validation as { ok?: unknown; issues?: unknown } | undefined;
  const ok = typeof validationRaw?.ok === 'boolean' ? validationRaw.ok : true;
  const issues = Array.isArray(validationRaw?.issues)
    ? validationRaw.issues.filter((x): x is string => typeof x === 'string')
    : [];

  return {
    runId: run.id,
    initialPostText: postText,
    validation: { ok, issues },
    initialQualityReview: coerceStoredQualityReview(run.postQualityReview),
  };
}

export function formatGenerationHistoryStamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const deltaMs = now.getTime() - date.getTime();
  const minutes = Math.floor(deltaMs / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24 && date.getDate() === now.getDate()) return `${hours}h ago`;

  const isThisYear = date.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    ...(isThisYear ? {} : { year: 'numeric' }),
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function audienceTagsFromField(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return [];
  return text.split(',').map((s) => s.trim()).filter(Boolean);
}

/**
 * Restores the from-scratch form from a persisted run so "Back to edit" matches what was generated.
 */
export function deriveFormDefaultsFromSavedRun(run: PostGenerationSavedRunDTO): {
  idea: string;
  tone: string;
  length: string;
  audienceTags: string[];
} {
  const intake = run.intake as Record<string, unknown> | undefined;
  const normalized = run.normalized as Record<string, unknown> | undefined;

  const ideaField = typeof intake?.idea === 'string' ? intake.idea.trim() : '';
  const topicField = typeof intake?.topic === 'string' ? intake.topic.trim() : '';
  const normTopic = typeof normalized?.topic === 'string' ? normalized.topic.trim() : '';
  const idea = ideaField || topicField || normTopic;

  const toneRaw =
    (typeof intake?.tone === 'string' && intake.tone.trim()) ||
    (typeof normalized?.tone === 'string' && normalized.tone.trim()) ||
    'professional';

  const lengthRaw =
    (typeof intake?.length === 'string' && intake.length.trim()) ||
    (typeof normalized?.length === 'string' && normalized.length.trim()) ||
    'medium';

  const tagsFromIntake = audienceTagsFromField(intake?.audience);
  const audienceTags =
    tagsFromIntake.length > 0 ? tagsFromIntake : audienceTagsFromField(normalized?.audience);

  return {
    idea,
    tone: toneRaw,
    length: lengthRaw,
    audienceTags,
  };
}
