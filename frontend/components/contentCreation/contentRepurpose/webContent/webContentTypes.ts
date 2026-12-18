import type {
  DocumentChatMessage,
  DocumentGenerateSettings,
  DocumentUnderstanding,
  PostBrief,
} from '../documents/documentsTypes';

export type { DocumentChatMessage, DocumentGenerateSettings, DocumentUnderstanding, PostBrief };

export type WebContentPhase = 'urls' | 'analyzing' | 'intelligence' | 'generate';

export type WebUrlItem = {
  id: string;
  url: string;
  /** Display hostname after normalization */
  hostname: string;
};

export type WebAnalysisStepId =
  | 'fetching'
  | 'extracting'
  | 'structuring'
  | 'themes'
  | 'insights'
  | 'knowledge';

export type WebAnalysisStepState = {
  id: WebAnalysisStepId;
  label: string;
  description: string;
  status: 'pending' | 'active' | 'complete';
};
