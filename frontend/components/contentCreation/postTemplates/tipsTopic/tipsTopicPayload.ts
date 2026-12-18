import type { TextPostGenerationPayload } from '@/services/postGenerationTypes';
import type { PostGenerationSavedRunDTO } from '@/services/postGenerationTypes';
import { deriveTemplateSettingsFromIntake } from '../deriveTemplateSettingsFromIntake';
import { POST_TEMPLATE_SOURCE } from '../types';
import type { TipsTopicAudienceLevel, TipsTopicFormState } from './tipsTopicTypes';
import type { PostTemplateSharedSettings } from '../types';

export const TIPS_TOPIC_TEMPLATE_ID = 'tips-topic' as const;

const AUDIENCE_LEVEL_LABELS: Record<Exclude<TipsTopicAudienceLevel, ''>, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

function formatAudienceLevel(level: TipsTopicAudienceLevel): string {
  if (!level) return 'N/A';
  return AUDIENCE_LEVEL_LABELS[level];
}

export function composeTipsTopicTopic(form: TipsTopicFormState): string {
  const lines = [
    'Format: Tips on a topic LinkedIn post',
    '',
    `Topic: ${form.topic.trim()}`,
    '',
    'Tips:',
    form.tips.trim(),
    '',
    `Audience level: ${formatAudienceLevel(form.audienceLevel)}`,
    `Common mistake to avoid: ${form.mistakeToAvoid.trim() || 'N/A'}`,
  ];
  return lines.join('\n');
}

export function buildTipsTopicPostPayload(
  form: TipsTopicFormState,
  settings: PostTemplateSharedSettings
): TextPostGenerationPayload & {
  source: typeof POST_TEMPLATE_SOURCE;
  templateId: typeof TIPS_TOPIC_TEMPLATE_ID;
  templateFields: TipsTopicFormState;
} {
  const topic = composeTipsTopicTopic(form);

  return {
    idea: topic,
    topic,
    tone: settings.tone,
    length: settings.length,
    audience: settings.audienceTags.length ? settings.audienceTags : undefined,
    contentStyle: 'listicle',
    goal: 'authority',
    locale: 'en-US',
    emojiPolicy: 'minimal',
    hashtagPolicy: 'few',
    source: POST_TEMPLATE_SOURCE,
    templateId: TIPS_TOPIC_TEMPLATE_ID,
    templateFields: { ...form },
  };
}

export function deriveTipsTopicFormFromRun(run: PostGenerationSavedRunDTO): {
  form: TipsTopicFormState;
  settings: PostTemplateSharedSettings;
} | null {
  const intake = run.intake as Record<string, unknown> | undefined;
  if (!intake || intake.templateId !== TIPS_TOPIC_TEMPLATE_ID) return null;

  const fields = intake.templateFields as Record<string, unknown> | undefined;

  const str = (key: keyof TipsTopicFormState) =>
    typeof fields?.[key] === 'string' ? String(fields[key]) : '';

  const level = str('audienceLevel') as TipsTopicAudienceLevel;
  const validLevel =
    level === 'beginner' || level === 'intermediate' || level === 'advanced' ? level : '';

  return {
    form: {
      topic: str('topic'),
      tips: str('tips'),
      audienceLevel: validLevel,
      mistakeToAvoid: str('mistakeToAvoid'),
    },
    settings: deriveTemplateSettingsFromIntake(run),
  };
}
