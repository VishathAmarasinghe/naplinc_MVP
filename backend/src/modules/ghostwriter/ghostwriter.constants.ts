export const GHOSTWRITER_MAX_QUESTIONS = 8;

export const GHOSTWRITER_POST_TYPES = [
  'personal_story',
  'educational',
  'thought_leadership',
  'career_lesson',
  'startup_update',
  'achievement',
  'learning',
  'opinion',
] as const;

export type GhostwriterPostTypeId = (typeof GHOSTWRITER_POST_TYPES)[number];

export function isGhostwriterPostTypeId(v: string): v is GhostwriterPostTypeId {
  return (GHOSTWRITER_POST_TYPES as readonly string[]).includes(v);
}

export const GHOSTWRITER_POST_TYPE_LABELS: Record<GhostwriterPostTypeId, string> = {
  personal_story: 'Personal Story',
  educational: 'Educational',
  thought_leadership: 'Thought Leadership',
  career_lesson: 'Career Lesson',
  startup_update: 'Startup Update',
  achievement: 'Achievement',
  learning: 'Learning',
  opinion: 'Opinion',
};

export const GHOSTWRITER_LINKEDIN_CHAR_MAX = 3000;
