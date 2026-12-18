import type { GhostwriterPostTypeId, GhostwriterProgressStepId } from './types';

export const MAX_GHOSTWRITER_QUESTIONS = 8;

export type GhostwriterPostTypeOption = {
  id: GhostwriterPostTypeId;
  title: string;
  description: string;
};

export const GHOSTWRITER_POST_TYPES: GhostwriterPostTypeOption[] = [
  {
    id: 'personal_story',
    title: 'Personal Story',
    description: 'Share a real experience with a clear lesson or takeaway.',
  },
  {
    id: 'educational',
    title: 'Educational',
    description: 'Explain a concept, bust a myth, or teach something practical.',
  },
  {
    id: 'thought_leadership',
    title: 'Thought Leadership',
    description: 'Share a perspective that challenges conventional thinking.',
  },
  {
    id: 'career_lesson',
    title: 'Career Lesson',
    description: 'Reflect on growth, mistakes, or advice from your career.',
  },
  {
    id: 'startup_update',
    title: 'Startup Update',
    description: 'Announce progress, learnings, or momentum from your venture.',
  },
  {
    id: 'achievement',
    title: 'Achievement',
    description: 'Celebrate a milestone while keeping the post grounded.',
  },
  {
    id: 'learning',
    title: 'Learning',
    description: 'Share something you recently learned and why it matters.',
  },
  {
    id: 'opinion',
    title: 'Opinion',
    description: 'Take a clear stance on a topic your audience cares about.',
  },
];

export type GhostwriterProgressStepConfig = {
  id: GhostwriterProgressStepId;
  label: string;
};

export const GHOSTWRITER_PROGRESS_STEPS: GhostwriterProgressStepConfig[] = [
  { id: 'post_type', label: 'Post Type' },
  { id: 'core_idea', label: 'Core Idea' },
  { id: 'key_details', label: 'Key Details' },
  { id: 'tone_style', label: 'Tone & Style' },
  { id: 'generate', label: 'Generate' },
];

export const GHOSTWRITER_GENERATION_STAGES = [
  'Crafting your hook…',
  'Structuring your story…',
  'Optimizing readability…',
  'Finalizing your post…',
] as const;

export const GHOSTWRITER_CORE_IDEA_PROMPT =
  'What do you want to talk about?';

export const GHOSTWRITER_CORE_IDEA_HINT =
  'Share the core idea in your own words — rough notes are perfect. You do not need to write the full post.';
