export type AnalysisStepId =
  | "processing"
  | "chunking"
  | "themes"
  | "insights"
  | "knowledge";

export type UnderstandingPoint = {
  topic: string;
  description: string;
};

export type DocumentUnderstanding = {
  summary: string;
  themes: UnderstandingPoint[];
  insights: UnderstandingPoint[];
  angles: UnderstandingPoint[];
};

export type FileUnderstanding = {
  fileId: string;
  filename: string;
  summary: string;
  themes: UnderstandingPoint[];
  insights: UnderstandingPoint[];
  angles: UnderstandingPoint[];
  sectionsReviewed: { heading: string; reason: string }[];
  evidenceChunkIds: string[];
  contentValue: "low" | "medium" | "high";
};

export type FileOutlineSection = {
  headingPath: string[];
  sectionKey: string;
  chunkIndexFrom: number;
  chunkIndexTo: number;
  chunkCount: number;
};

export type PostBriefItemKind = "theme" | "insight" | "angle" | "note" | "chat";

export type PostBriefItem = {
  id: string;
  kind: PostBriefItemKind;
  text: string;
  sourceLabel: string;
};

export type PostBrief = {
  direction: string | null;
  items: PostBriefItem[];
};

export type ContentRepurposeAnalyzeEvent =
  | {
      type: "step";
      step: AnalysisStepId;
      status: "started" | "completed" | "failed";
      detail?: Record<string, unknown>;
    }
  | { type: "heartbeat"; step: AnalysisStepId; at: string }
  | { type: "done"; sessionId: string; understanding: DocumentUnderstanding }
  | { type: "error"; message: string };

export const EMPTY_POST_BRIEF: PostBrief = {
  direction: null,
  items: [],
};

export type GenerateSettingsInput = {
  tone: string;
  length: string;
  audienceTags: string[];
};

export type GenerateRequestBody = {
  instruction: string;
  intent?: string;
  settings: GenerateSettingsInput;
  brief?: PostBrief;
};
