import type { RecentStruggleFormState } from './recentStruggleTypes';

export type RecentStruggleValidation = {
  valid: boolean;
  errors: Partial<Record<keyof RecentStruggleFormState, string>>;
};

export function validateRecentStruggleForm(form: RecentStruggleFormState): RecentStruggleValidation {
  const errors: Partial<Record<keyof RecentStruggleFormState, string>> = {};

  const struggle = form.struggle.trim();
  if (struggle.length < 40) {
    errors.struggle = 'Describe what went wrong (at least 40 characters).';
  } else if (struggle.length > 1500) {
    errors.struggle = 'Keep this under 1500 characters.';
  }

  const learned = form.whatYouLearned.trim();
  if (learned.length < 30) {
    errors.whatYouLearned = 'Share what you learned (at least 30 characters).';
  } else if (learned.length > 1000) {
    errors.whatYouLearned = 'Keep this under 1000 characters.';
  }

  const beforeAfter = form.beforeAfter.trim();
  if (beforeAfter.length > 1000) errors.beforeAfter = 'Keep this under 1000 characters.';

  const advice = form.advice.trim();
  if (advice.length > 1000) errors.advice = 'Keep this under 1000 characters.';

  return { valid: Object.keys(errors).length === 0, errors };
}
