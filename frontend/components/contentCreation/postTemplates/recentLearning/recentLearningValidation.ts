import type { RecentLearningFormState } from './recentLearningTypes';

export type RecentLearningValidation = {
  valid: boolean;
  errors: Partial<Record<keyof RecentLearningFormState, string>>;
};

export function validateRecentLearningForm(form: RecentLearningFormState): RecentLearningValidation {
  const errors: Partial<Record<keyof RecentLearningFormState, string>> = {};

  const learned = form.whatYouLearned.trim();
  if (learned.length < 30) {
    errors.whatYouLearned = 'Describe what you learned (at least 30 characters).';
  } else if (learned.length > 1500) {
    errors.whatYouLearned = 'Keep this under 1500 characters.';
  }

  const how = form.howYouLearnedIt.trim();
  if (how.length < 5) {
    errors.howYouLearnedIt = 'Say how you learned it (e.g. course, project, mentor).';
  } else if (how.length > 200) {
    errors.howYouLearnedIt = 'Keep this under 200 characters.';
  }

  const why = form.whyItMatters.trim();
  if (why.length > 1000) errors.whyItMatters = 'Keep this under 1000 characters.';

  const advice = form.adviceForReader.trim();
  if (advice.length > 1000) errors.adviceForReader = 'Keep this under 1000 characters.';

  return { valid: Object.keys(errors).length === 0, errors };
}
