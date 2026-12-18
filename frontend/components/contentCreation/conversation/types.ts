export type ConversationMessageRole = 'user' | 'assistant';

export type ConversationMessage = {
  id: string;
  role: ConversationMessageRole;
  content: string;
  createdAt: string;
  /** Shown below assistant messages — tap to send as next user message. */
  followUpSuggestions?: string[];
  /** Assistant message still receiving streamed tokens. */
  isStreaming?: boolean;
};

export type ConversationExtractedContext = {
  topic: string | null;
  audience: string | null;
  mainInsight: string | null;
  tone: string | null;
  hookIdeas: string[];
};

export type ConversationFlowPhase =
  | 'chat'
  | 'understanding'
  | 'generating'
  | 'complete';

export type ConversationDevelopedSummary = {
  overview: string;
  points: string[];
};

export type ConversationSessionState = {
  sessionId: string;
  phase: ConversationFlowPhase;
  messages: ConversationMessage[];
  extractedContext: ConversationExtractedContext;
  generationReady: boolean;
  readinessScore: number;
  isAssistantTyping: boolean;
  isLoadingSummary: boolean;
  developedSummary: ConversationDevelopedSummary | null;
  generatedDraft: string | null;
  postGenerationRunId: string | null;
};
