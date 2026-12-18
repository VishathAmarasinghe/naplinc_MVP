import type { TextPostGenerationPayload } from '@/services/postGenerationTypes';
import type { PostGenerationSavedRunDTO } from '@/services/postGenerationTypes';
import { deriveTemplateSettingsFromIntake } from '../deriveTemplateSettingsFromIntake';
import { POST_TEMPLATE_SOURCE } from '../types';
import type { ToolLoveFormState } from './toolLoveTypes';
import type { PostTemplateSharedSettings } from '../types';

export const TOOL_LOVE_TEMPLATE_ID = 'tool-love' as const;

export function composeToolLoveTopic(form: ToolLoveFormState): string {
  const lines = [
    'Format: Tool recommendation LinkedIn post',
    '',
    `Tool: ${form.toolName.trim()}`,
    '',
    'What it does:',
    form.whatItDoes.trim(),
    '',
    'How I use it:',
    form.howYouUseIt.trim(),
    '',
    `Who should try it: ${form.whoShouldTryIt.trim() || 'N/A'}`,
    `Honest limitation: ${form.limitation.trim() || 'N/A'}`,
  ];
  if (form.cta.trim()) lines.push('', `Preferred CTA: ${form.cta.trim()}`);
  return lines.join('\n');
}

export function buildToolLovePostPayload(
  form: ToolLoveFormState,
  settings: PostTemplateSharedSettings
): TextPostGenerationPayload & {
  source: typeof POST_TEMPLATE_SOURCE;
  templateId: typeof TOOL_LOVE_TEMPLATE_ID;
  templateFields: ToolLoveFormState;
} {
  const topic = composeToolLoveTopic(form);

  return {
    idea: topic,
    topic,
    tone: settings.tone,
    length: settings.length,
    audience: settings.audienceTags.length ? settings.audienceTags : undefined,
    contentStyle: 'listicle',
    goal: 'engagement',
    locale: 'en-US',
    emojiPolicy: 'minimal',
    hashtagPolicy: 'few',
    mustInclude: [form.toolName.trim()],
    cta: form.cta.trim() || undefined,
    source: POST_TEMPLATE_SOURCE,
    templateId: TOOL_LOVE_TEMPLATE_ID,
    templateFields: { ...form },
  };
}

export function deriveToolLoveFormFromRun(run: PostGenerationSavedRunDTO): {
  form: ToolLoveFormState;
  settings: PostTemplateSharedSettings;
} | null {
  const intake = run.intake as Record<string, unknown> | undefined;
  if (!intake || intake.templateId !== TOOL_LOVE_TEMPLATE_ID) return null;

  const fields = intake.templateFields as Record<string, unknown> | undefined;

  const str = (key: keyof ToolLoveFormState) =>
    typeof fields?.[key] === 'string' ? String(fields[key]) : '';

  return {
    form: {
      toolName: str('toolName'),
      whatItDoes: str('whatItDoes'),
      howYouUseIt: str('howYouUseIt'),
      whoShouldTryIt: str('whoShouldTryIt'),
      limitation: str('limitation'),
      cta: str('cta'),
    },
    settings: deriveTemplateSettingsFromIntake(run),
  };
}
