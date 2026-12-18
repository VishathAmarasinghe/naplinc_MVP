export type DocumentsPhase = 'upload' | 'analyzing' | 'intelligence' | 'generate';

export type DocumentUploadItem = {
  id: string;
  file: File;
  name: string;
  size: number;
};

import type { UnderstandingPoint } from '../shared/understandingPoints';

export type { UnderstandingPoint };

export type DocumentUnderstanding = {
  summary: string;
  themes: UnderstandingPoint[];
  insights: UnderstandingPoint[];
  angles: UnderstandingPoint[];
};

export type DocumentChatSource = {
  title: string;
  fileId: string;
};

export type DocumentChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isStreaming?: boolean;
  sources?: DocumentChatSource[];
};

export type DocumentGenerateSettings = {
  tone: string;
  length: string;
  audienceTags: string[];
};

export type PostBriefItemKind = 'theme' | 'insight' | 'angle' | 'note' | 'chat';

export type PostBriefItem = {
  id: string;
  kind: PostBriefItemKind;
  text: string;
  sourceLabel: string;
};

export type PostBrief = {
  /** Single post direction (from a content angle). */
  direction: string | null;
  items: PostBriefItem[];
};

export type AnalysisStepId =
  | 'processing'
  | 'chunking'
  | 'themes'
  | 'insights'
  | 'knowledge';

export type AnalysisStepState = {
  id: AnalysisStepId;
  label: string;
  description: string;
  status: 'pending' | 'active' | 'complete';
};

export const EMPTY_POST_BRIEF: PostBrief = {
  direction: null,
  items: [],
};
