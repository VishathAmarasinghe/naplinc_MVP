import type { PostGenerationSavedRunDTO } from '@/services/postGenerationTypes';
import type { PostTemplateSharedSettings } from './types';

function audienceTagsFromField(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return [];
  return text.split(',').map((s) => s.trim()).filter(Boolean);
}

export function deriveTemplateSettingsFromIntake(
  run: PostGenerationSavedRunDTO
): PostTemplateSharedSettings {
  const intake = run.intake as Record<string, unknown> | undefined;
  const normalized = run.normalized as Record<string, unknown> | undefined;

  const audienceRaw = intake?.audience ?? normalized?.audience;
  const audienceTags = audienceTagsFromField(audienceRaw);

  return {
    tone:
      (typeof intake?.tone === 'string' && intake.tone) ||
      (typeof normalized?.tone === 'string' && normalized.tone) ||
      'professional',
    length:
      (typeof intake?.length === 'string' && intake.length) ||
      (typeof normalized?.length === 'string' && normalized.length) ||
      'medium',
    audienceTags,
  };
}
