export type RecentStruggleFormState = {
  struggle: string;
  whatYouLearned: string;
  beforeAfter: string;
  advice: string;
};

export const EMPTY_RECENT_STRUGGLE_FORM: RecentStruggleFormState = {
  struggle: '',
  whatYouLearned: '',
  beforeAfter: '',
  advice: '',
};
