/** Aligns with docs/TEXT_ONLY_LINKEDIN_POST_GRAPH.md — canonical + extended tones for the form. */

export type SelectOption = { value: string; label: string };

/** Primary UI tones (first 14 match design spec; extended tones follow). */
export const TONE_OF_VOICE_OPTIONS: SelectOption[] = [
  { value: 'excited', label: 'Excited' },
  { value: 'professional', label: 'Professional' },
  { value: 'encouraging', label: 'Encouraging' },
  { value: 'funny', label: 'Funny' },
  { value: 'dramatic', label: 'Dramatic' },
  { value: 'candid', label: 'Candid' },
  { value: 'casual', label: 'Casual' },
  { value: 'convincing', label: 'Convincing' },
  { value: 'urgent', label: 'Urgent' },
  { value: 'engaging', label: 'Engaging' },
  { value: 'creative', label: 'Creative' },
  { value: 'worried', label: 'Worried' },
  { value: 'passionate', label: 'Passionate' },
  { value: 'informative', label: 'Informative' },
  { value: 'grateful', label: 'Grateful' },
  { value: 'thoughtful', label: 'Thoughtful' },
  { value: 'empathetic', label: 'Empathetic' },
  { value: 'inspirational', label: 'Inspirational' },
  { value: 'direct', label: 'Direct' },
  { value: 'curious', label: 'Curious' },
  { value: 'authoritative', label: 'Authoritative' },
  { value: 'humble', label: 'Humble' },
];

export const CONTENT_STYLE_OPTIONS: SelectOption[] = [
  { value: 'hook_insight_cta', label: 'Hook → Insight → CTA' },
  { value: 'listicle', label: 'Key Takeaways' },
  { value: 'story_lesson', label: 'Story → Lesson' },
  { value: 'framework', label: 'Simple Framework' },
  { value: 'hot_take', label: 'Perspective / Take' },
  { value: 'announcement', label: 'Announcement' },
];

export const GOAL_OPTIONS: SelectOption[] = [
  { value: 'engagement', label: 'Engagement' },
  { value: 'authority', label: 'Authority' },
  { value: 'lead_gen', label: 'Lead Generation' },
  { value: 'hiring', label: 'Hiring' },
  { value: 'announcement', label: 'Announcement' },
  { value: 'community', label: 'Community' },
];

export const LENGTH_OPTIONS: SelectOption[] = [
  { value: 'short', label: 'Short' },
  { value: 'medium', label: 'Medium' },
  { value: 'long', label: 'Long' },
];

export const AUDIENCE_PRESET_CHIPS = [
  'B2B Founders',
  'SaaS Leaders',
  'Marketing Professionals',
  'Sales Teams',
  'Product Managers',
  'Engineers',
  'HR Leaders',
  'Job Seekers',
  'C-Level Executives',
  'Small Business Owners',
  'Consultants',
  'Investors',
] as const;

export const IDEA_INPUT_PROMPT = 'Describe what you want to write about...';

export const IDEA_INPUT_EXAMPLE =
  'Last week I realized most developers spend too much time optimizing tiny details instead of shipping fast. I want to write about how speed matters more than perfection early on.';

export const EMOJI_POLICY_OPTIONS: SelectOption[] = [
  { value: 'none', label: 'None' },
  { value: 'minimal', label: 'Minimal' },
  { value: 'normal', label: 'Normal' },
];

export const HASHTAG_POLICY_OPTIONS: SelectOption[] = [
  { value: 'none', label: 'None' },
  { value: 'few', label: 'Few (3–5)' },
  { value: 'normal', label: 'Normal' },
];
