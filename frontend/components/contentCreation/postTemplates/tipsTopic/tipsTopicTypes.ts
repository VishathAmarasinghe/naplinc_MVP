export type TipsTopicAudienceLevel = '' | 'beginner' | 'intermediate' | 'advanced';

export type TipsTopicFormState = {
  topic: string;
  tips: string;
  audienceLevel: TipsTopicAudienceLevel;
  mistakeToAvoid: string;
};

export const EMPTY_TIPS_TOPIC_FORM: TipsTopicFormState = {
  topic: '',
  tips: '',
  audienceLevel: '',
  mistakeToAvoid: '',
};

export const TIPS_TOPIC_AUDIENCE_LEVELS: { value: TipsTopicAudienceLevel; label: string }[] = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];
