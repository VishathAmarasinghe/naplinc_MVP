export type GhostwriterPostTypeId =
  | 'personal_story'
  | 'educational'
  | 'thought_leadership'
  | 'career_lesson'
  | 'startup_update'
  | 'achievement'
  | 'learning'
  | 'opinion';

export type GhostwriterQuestionInputType =
  | 'text'
  | 'text_with_suggestions'
  | 'single_select'
  | 'multi_select';

export type GhostwriterSelectOption = {
  id: string;
  label: string;
  description?: string;
};

export type GhostwriterQuestion = {
  id: string;
  prompt: string;
  inputType: GhostwriterQuestionInputType;
  /** Short chips or starter phrases — rendered as selectable cards when combined with text input. */
  suggestions?: string[];
  /** Structured choices — rendered as selection cards. */
  options?: GhostwriterSelectOption[];
  placeholder?: string;
  /** Allow free-text alongside suggestions or an "other" path for selects. */
  allowCustomInput?: boolean;
};

export type GhostwriterAnswer = {
  questionId: string;
  prompt: string;
  value: string | string[];
};

export type GhostwriterSummarySection = {
  title: string;
  detail: string;
};

export type GhostwriterUnderstandingSummary = {
  overallSummary: string;
  sections: GhostwriterSummarySection[];
  /** Legacy compact lines; optional when sections are present. */
  bullets?: string[];
};

/** Top-level flow phases — distinct from from-scratch form → agents → preview. */
export type GhostwriterFlowPhase =
  | 'post_type'
  | 'core_idea'
  | 'questions'
  | 'summary'
  | 'generating'
  | 'complete';

export type GhostwriterProgressStepId =
  | 'post_type'
  | 'core_idea'
  | 'key_details'
  | 'tone_style'
  | 'generate';

export type GhostwriterSessionState = {
  sessionId: string;
  phase: GhostwriterFlowPhase;
  postType: GhostwriterPostTypeId | null;
  coreIdea: string;
  answers: GhostwriterAnswer[];
  currentQuestion: GhostwriterQuestion | null;
  questionIndex: number;
  totalQuestionsAsked: number;
  summary: GhostwriterUnderstandingSummary | null;
  generatedDraft: string | null;
  isLoadingQuestion: boolean;
  isLoadingSummary: boolean;
};
