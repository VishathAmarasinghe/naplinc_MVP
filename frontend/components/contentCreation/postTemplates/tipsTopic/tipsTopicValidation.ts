import type { TipsTopicFormState } from './tipsTopicTypes';

export type TipsTopicValidation = {
  valid: boolean;
  errors: Partial<Record<keyof TipsTopicFormState, string>>;
};

function countTipLines(tips: string): number {
  return tips
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean).length;
}

export function validateTipsTopicForm(form: TipsTopicFormState): TipsTopicValidation {
  const errors: Partial<Record<keyof TipsTopicFormState, string>> = {};

  const topic = form.topic.trim();
  if (topic.length < 3) {
    errors.topic = 'Enter a topic (at least 3 characters).';
  } else if (topic.length > 120) {
    errors.topic = 'Keep the topic under 120 characters.';
  }

  const tips = form.tips.trim();
  if (tips.length < 50) {
    errors.tips = 'Add your tips (at least 50 characters).';
  } else if (tips.length > 2000) {
    errors.tips = 'Keep tips under 2000 characters.';
  } else if (countTipLines(tips) < 3) {
    errors.tips = 'Include at least 3 tips — one per line.';
  }

  const mistake = form.mistakeToAvoid.trim();
  if (mistake.length > 300) {
    errors.mistakeToAvoid = 'Keep this under 300 characters.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}
