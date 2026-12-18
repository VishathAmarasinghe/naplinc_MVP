import type { AnalysisStepId } from './documentsTypes';

/** Query param for resuming a repurpose session (`?session=<uuid>`). */
export const DOCUMENTS_SESSION_QUERY_PARAM = 'session';

export const DOCUMENTS_MAX_FILES = 3;

export const DOCUMENTS_MAX_FILE_BYTES = 25 * 1024 * 1024;

export const DOCUMENTS_ACCEPT =
  '.pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.rtf,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/markdown,text/rtf';

export const DOCUMENTS_ACCEPT_LABEL = 'PDF, DOCX, PPTX, TXT, MD, RTF';

export const ANALYSIS_STEPS: { id: AnalysisStepId; label: string; description: string }[] = [
  {
    id: 'processing',
    label: 'Processing documents',
    description: 'Reading and normalizing your files',
  },
  {
    id: 'chunking',
    label: 'Chunking content',
    description: 'Breaking material into meaningful sections',
  },
  {
    id: 'themes',
    label: 'Extracting themes',
    description: 'ReAct analysis per document (outline, retrieval, selective reads)',
  },
  {
    id: 'insights',
    label: 'Identifying insights',
    description: 'Surfacing ideas worth sharing on LinkedIn',
  },
  {
    id: 'knowledge',
    label: 'Building knowledge layer',
    description: 'Connecting themes into post-ready angles',
  },
];

export const DOCUMENTS_CHAT_PROMPTS = [
  'Give me post ideas from these documents',
  'What is the strongest insight?',
  'What can I write about this?',
  'Turn this into a LinkedIn hook',
];

export const DOCUMENTS_NEXT_ACTIONS = [
  { id: 'generate', label: 'Generate LinkedIn post' },
  { id: 'chat', label: 'Ask questions about your content' },
  { id: 'insights', label: 'Extract key insights' },
  { id: 'ideas', label: 'Create multiple post ideas' },
] as const;

export const TRANSFORMATION_INTENT_OPTIONS = [
  { value: 'thought_leadership', label: 'Thought leadership' },
  { value: 'educational', label: 'Educational' },
  { value: 'storytelling', label: 'Storytelling' },
  { value: 'personal_insight', label: 'Personal insight' },
  { value: 'professional_summary', label: 'Professional summary' },
  { value: 'contrarian', label: 'Contrarian opinion' },
];
