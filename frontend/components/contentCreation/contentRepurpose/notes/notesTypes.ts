import type {
  DocumentChatMessage,
  DocumentGenerateSettings,
  DocumentUnderstanding,
  PostBrief,
  PostBriefItemKind,
} from '../documents/documentsTypes';

export type {
  DocumentChatMessage,
  DocumentGenerateSettings,
  DocumentUnderstanding,
  PostBrief,
  PostBriefItemKind,
};

export type NotesPhase = 'compose' | 'analyzing' | 'intelligence' | 'generate';

export type NotesInputItem = {
  id: string;
  title: string;
  body: string;
};
