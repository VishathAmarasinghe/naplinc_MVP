/** Allowed `contentStyle` values (see docs/TEXT_ONLY_LINKEDIN_POST_GRAPH.md). */
export const CONTENT_STYLES = new Set([
  'hook_insight_cta',
  'listicle',
  'story_lesson',
  'framework',
  'hot_take',
  'announcement',
]);

export const GOALS = new Set(['engagement', 'authority', 'lead_gen', 'hiring', 'announcement', 'community']);

export const LENGTHS = new Set(['short', 'medium', 'long']);

export const EMOJI_POLICIES = new Set(['none', 'minimal', 'normal']);

export const HASHTAG_POLICIES = new Set(['none', 'few', 'normal']);

/** Tones from product spec; unknown tones are rejected at normalize. */
export const TONES = new Set([
  'excited',
  'professional',
  'encouraging',
  'funny',
  'dramatic',
  'candid',
  'casual',
  'convincing',
  'urgent',
  'engaging',
  'creative',
  'worried',
  'passionate',
  'informative',
  'grateful',
  'thoughtful',
  'empathetic',
  'inspirational',
  'direct',
  'curious',
  'authoritative',
  'humble',
  'analytical',
  'reflective',
  'diplomatic',
  'optimistic',
  'warm',
  'warm_professional',
  'storytelling',
]);
