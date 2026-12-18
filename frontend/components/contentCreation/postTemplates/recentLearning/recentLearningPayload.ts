import type { TextPostGenerationPayload } from '@/services/postGenerationTypes';
import type { PostGenerationSavedRunDTO } from '@/services/postGenerationTypes';
import { deriveTemplateSettingsFromIntake } from '../deriveTemplateSettingsFromIntake';
import { POST_TEMPLATE_SOURCE } from '../types';
import type { RecentLearningFormState } from './recentLearningTypes';
import type { PostTemplateSharedSettings } from '../types';

export const RECENT_LEARNING_TEMPLATE_ID = 'recent-learning' as const;

export function composeRecentLearningTopic(form: RecentLearningFormState): string {
  const lines = [
    'Format: Recent learning LinkedIn post',
    '',
    'What I learned:',
    form.whatYouLearned.trim(),
    '',
    `How I learned it: ${form.howYouLearnedIt.trim()}`,
    '',
    `Why it matters: ${form.whyItMatters.trim() || 'N/A'}`,
    `Advice for others: ${form.adviceForReader.trim() || 'N/A'}`,
  ];
  return lines.join('\n');
}

export function buildRecentLearningPostPayload(
  form: RecentLearningFormState,
  settings: PostTemplateSharedSettings
): TextPostGenerationPayload & {
  source: typeof POST_TEMPLATE_SOURCE;
  templateId: typeof RECENT_LEARNING_TEMPLATE_ID;
  templateFields: RecentLearningFormState;
} {
  const topic = composeRecentLearningTopic(form);

  return {
    idea: topic,
    topic,
    tone: settings.tone,
    length: settings.length,
    audience: settings.audienceTags.length ? settings.audienceTags : undefined,
    contentStyle: 'story_lesson',
    goal: 'engagement',
    locale: 'en-US',
    emojiPolicy: 'minimal',
    hashtagPolicy: 'few',
    source: POST_TEMPLATE_SOURCE,
    templateId: RECENT_LEARNING_TEMPLATE_ID,
    templateFields: { ...form },
  };
}

export function deriveRecentLearningFormFromRun(run: PostGenerationSavedRunDTO): {
  form: RecentLearningFormState;
  settings: PostTemplateSharedSettings;
} | null {
  const intake = run.intake as Record<string, unknown> | undefined;
  if (!intake || intake.templateId !== RECENT_LEARNING_TEMPLATE_ID) return null;

  const fields = intake.templateFields as Record<string, unknown> | undefined;

  const str = (key: keyof RecentLearningFormState) =>
    typeof fields?.[key] === 'string' ? String(fields[key]) : '';

  return {
    form: {
      whatYouLearned: str('whatYouLearned'),
      howYouLearnedIt: str('howYouLearnedIt'),
      whyItMatters: str('whyItMatters'),
      adviceForReader: str('adviceForReader'),
    },
    settings: deriveTemplateSettingsFromIntake(run),
  };
}
