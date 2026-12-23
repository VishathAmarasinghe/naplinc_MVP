import type {
  AnalysisStepId,
  DocumentGenerateSettings,
  DocumentUnderstanding,
  PostBrief,
} from '@/components/contentCreation/contentRepurpose/documents/documentsTypes';

export type { AnalysisStepId };

export type ContentRepurposeSessionStatus = 'UPLOADING' | 'ANALYZING' | 'READY' | 'FAILED';

export type ContentRepurposeSessionDTO = {
  id: string;
  status: ContentRepurposeSessionStatus;
  sourceType?: 'documents' | 'web' | 'notes';
  saveToWorkspace: boolean;
  analysisStep: string | null;
  analysisError: string | null;
  understanding: DocumentUnderstanding | null;
  brief: PostBrief;
  fileCount: number;
  files: {
    id: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    parseStatus: string;
    parseError: string | null;
    contentValue?: string | null;
    fileSummary?: string | null;
  }[];
  chatMessages: {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    createdAt: string;
    sources?: { title: string; fileId: string }[];
  }[];
  lastPostRunId: string | null;
};

export type ContentRepurposeAnalyzeEvent =
  | {
      type: 'step';
      step: AnalysisStepId;
      status: 'started' | 'completed' | 'failed';
      detail?: Record<string, unknown>;
    }
  | { type: 'heartbeat'; step: AnalysisStepId; at: string }
  | { type: 'done'; sessionId: string; understanding: DocumentUnderstanding }
  | { type: 'error'; message: string };

export type ContentRepurposeChatStreamEvent =
  | { type: 'assistant_delta'; text: string }
  | { type: 'tool_call_started'; toolName: string; toolCallId?: string }
  | { type: 'tool_call_completed'; toolName: string; toolCallId?: string; preview?: string }
  | { type: 'tool_call_error'; toolName: string; toolCallId?: string; message: string }
  | {
      type: 'done';
      message: {
        id: string;
        role: 'assistant';
        content: string;
        createdAt: string;
        sources?: { title: string; fileId: string }[];
      };
      citationChunkIds?: string[];
      sources?: { title: string; fileId: string }[];
    }
  | { type: 'error'; message: string };

export type ContentRepurposeGenerateBody = {
  instruction: string;
  intent?: string;
  settings: DocumentGenerateSettings;
  brief?: PostBrief;
};
