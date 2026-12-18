import type { PostTemplateSharedSettings } from '../types';

export type RecentLearningFormState = {
  whatYouLearned: string;
  howYouLearnedIt: string;
  whyItMatters: string;
  adviceForReader: string;
};

export const EMPTY_RECENT_LEARNING_FORM: RecentLearningFormState = {
  whatYouLearned: '',
  howYouLearnedIt: '',
  whyItMatters: '',
  adviceForReader: '',
};

export type RecentLearningFormWithSettings = RecentLearningFormState & PostTemplateSharedSettings;
