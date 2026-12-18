import type { TextPostGenerationPayload } from '@/services/postGenerationTypes';
import type { PostGenerationSavedRunDTO } from '@/services/postGenerationTypes';
import { deriveTemplateSettingsFromIntake } from '../deriveTemplateSettingsFromIntake';
import { POST_TEMPLATE_SOURCE } from '../types';
import type { RecentStruggleFormState } from './recentStruggleTypes';
import type { PostTemplateSharedSettings } from '../types';

export const RECENT_STRUGGLE_TEMPLATE_ID = 'recent-struggle' as const;

export function composeRecentStruggleTopic(form: RecentStruggleFormState): string {
  const lines = [
    'Format: Recent struggle LinkedIn post',
    '',
    'What went wrong:',
    form.struggle.trim(),
    '',
    'What I learned:',
    form.whatYouLearned.trim(),
    '',
    `Before / after: ${form.beforeAfter.trim() || 'N/A'}`,
    `Advice for others: ${form.advice.trim() || 'N/A'}`,
  ];
  return lines.join('\n');
}

export function buildRecentStrugglePostPayload(
  form: RecentStruggleFormState,
  settings: PostTemplateSharedSettings
): TextPostGenerationPayload & {
  source: typeof POST_TEMPLATE_SOURCE;
  templateId: typeof RECENT_STRUGGLE_TEMPLATE_ID;
  templateFields: RecentStruggleFormState;
} {
  const topic = composeRecentStruggleTopic(form);

  return {
    idea: topic,
    topic,
    tone: settings.tone,
    length: settings.length,
    audience: settings.audienceTags.length ? settings.audienceTags : undefined,
    contentStyle: 'story_lesson',
    goal: 'community',
    locale: 'en-US',
    emojiPolicy: 'minimal',
    hashtagPolicy: 'few',
    source: POST_TEMPLATE_SOURCE,
    templateId: RECENT_STRUGGLE_TEMPLATE_ID,
    templateFields: { ...form },
  };
}

export function deriveRecentStruggleFormFromRun(run: PostGenerationSavedRunDTO): {
  form: RecentStruggleFormState;
  settings: PostTemplateSharedSettings;
} | null {
  const intake = run.intake as Record<string, unknown> | undefined;
  if (!intake || intake.templateId !== RECENT_STRUGGLE_TEMPLATE_ID) return null;

  const fields = intake.templateFields as Record<string, unknown> | undefined;

  const str = (key: keyof RecentStruggleFormState) =>
    typeof fields?.[key] === 'string' ? String(fields[key]) : '';

  return {
    form: {
      struggle: str('struggle'),
      whatYouLearned: str('whatYouLearned'),
      beforeAfter: str('beforeAfter'),
      advice: str('advice'),
    },
    settings: deriveTemplateSettingsFromIntake(run),
  };
}
