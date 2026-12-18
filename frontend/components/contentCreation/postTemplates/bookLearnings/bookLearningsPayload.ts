import type { TextPostGenerationPayload } from '@/services/postGenerationTypes';
import type { PostGenerationSavedRunDTO } from '@/services/postGenerationTypes';
import { POST_TEMPLATE_SOURCE } from '../types';
import type { BookLearningsFormState } from './bookLearningsTypes';
import type { PostTemplateSharedSettings } from '../types';

export const BOOK_LEARNINGS_TEMPLATE_ID = 'book-learnings' as const;

export function composeBookLearningsTopic(form: BookLearningsFormState): string {
  const lines = [
    'Format: Book learnings LinkedIn post',
    '',
    `Book: "${form.bookTitle.trim()}" by ${form.author.trim()}`,
    `Audience: ${form.whoItsFor.trim() || 'Professional audience on LinkedIn'}`,
    '',
    'Key takeaways:',
    form.keyTakeaways.trim(),
    '',
    `Personal angle: ${form.personalAngle.trim() || 'N/A'}`,
    `Quote to include: ${form.favoriteQuote.trim() || 'N/A'}`,
  ];
  if (form.cta.trim()) {
    lines.push('', `Preferred CTA: ${form.cta.trim()}`);
  }
  return lines.join('\n');
}

export function buildBookLearningsPostPayload(
  form: BookLearningsFormState,
  settings: PostTemplateSharedSettings
): TextPostGenerationPayload & {
  source: typeof POST_TEMPLATE_SOURCE;
  templateId: typeof BOOK_LEARNINGS_TEMPLATE_ID;
  templateFields: BookLearningsFormState;
} {
  const topic = composeBookLearningsTopic(form);
  const mustInclude = [form.bookTitle.trim(), form.author.trim()];
  if (form.favoriteQuote.trim()) mustInclude.push(form.favoriteQuote.trim());

  return {
    idea: topic,
    topic,
    tone: settings.tone,
    length: settings.length,
    audience: settings.audienceTags.length ? settings.audienceTags : undefined,
    contentStyle: 'story_lesson',
    goal: 'authority',
    locale: 'en-US',
    emojiPolicy: 'minimal',
    hashtagPolicy: 'few',
    mustInclude,
    cta: form.cta.trim() || undefined,
    source: POST_TEMPLATE_SOURCE,
    templateId: BOOK_LEARNINGS_TEMPLATE_ID,
    templateFields: { ...form },
  };
}

export function deriveBookLearningsFormFromRun(run: PostGenerationSavedRunDTO): {
  form: BookLearningsFormState;
  settings: PostTemplateSharedSettings;
} | null {
  const intake = run.intake as Record<string, unknown> | undefined;
  if (!intake || intake.templateId !== BOOK_LEARNINGS_TEMPLATE_ID) return null;

  const fields = intake.templateFields as Record<string, unknown> | undefined;
  const normalized = run.normalized as Record<string, unknown> | undefined;

  const str = (key: keyof BookLearningsFormState) =>
    typeof fields?.[key] === 'string' ? String(fields[key]) : '';

  const audienceRaw = intake.audience ?? normalized?.audience;
  const audienceTags = Array.isArray(audienceRaw)
    ? audienceRaw.map((a) => String(a).trim()).filter(Boolean)
    : typeof audienceRaw === 'string'
      ? audienceRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  return {
    form: {
      bookTitle: str('bookTitle'),
      author: str('author'),
      keyTakeaways: str('keyTakeaways'),
      whoItsFor: str('whoItsFor'),
      favoriteQuote: str('favoriteQuote'),
      personalAngle: str('personalAngle'),
      cta: str('cta'),
    },
    settings: {
      tone:
        (typeof intake.tone === 'string' && intake.tone) ||
        (typeof normalized?.tone === 'string' && normalized.tone) ||
        'professional',
      length:
        (typeof intake.length === 'string' && intake.length) ||
        (typeof normalized?.length === 'string' && normalized.length) ||
        'medium',
      audienceTags,
    },
  };
}
