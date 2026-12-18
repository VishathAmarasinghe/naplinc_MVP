import type { AnalysisStepId } from '../documents/documentsTypes';

export const NOTES_SESSION_QUERY_PARAM = 'session';

export const NOTES_MAX_COUNT = 12;

export const NOTES_MIN_CHARS = 12;

export const NOTES_MAX_CHARS = 24_000;

export const NOTES_BODY_PLACEHOLDER = `Each note needs at least ${NOTES_MIN_CHARS} characters. Use separate cards for different meetings, brainstorms, or topic clusters.`;

export const NOTES_CHAT_PROMPTS = [
  'What LinkedIn angles stand out from these notes?',
  'Summarize the strongest insight',
  'Turn this into a hook',
  'What should I post about first?',
];

export const NOTES_ANALYSIS_STEPS: {
  id: AnalysisStepId;
  label: string;
  description: string;
}[] = [
  {
    id: 'processing',
    label: 'Processing notes',
    description: 'Normalizing your rough inputs',
  },
  {
    id: 'chunking',
    label: 'Structuring content',
    description: 'Breaking notes into analyzable sections',
  },
  {
    id: 'themes',
    label: 'Extracting themes',
    description: 'Finding topics worth posting about',
  },
  {
    id: 'insights',
    label: 'Identifying insights',
    description: 'Surfacing takeaways for LinkedIn',
  },
  {
    id: 'knowledge',
    label: 'Building knowledge layer',
    description: 'Connecting ideas into post-ready angles',
  },
];
