import type {
  DocumentChatMessage,
  DocumentGenerateSettings,
  DocumentUnderstanding,
  PostBrief,
} from '../documents/documentsTypes';

export type { DocumentChatMessage, DocumentGenerateSettings, DocumentUnderstanding, PostBrief };

export type NotesPhase = 'compose' | 'analyzing' | 'intelligence' | 'generate';

export type NotesInputItem = {
  id: string;
  title: string;
  body: string;
};
