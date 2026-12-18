/** Raw request body from the client (camelCase). */
export type TextPostIntakeRaw = {
  /** Primary from-scratch field (UI). */
  idea?: string;
  /** Canonical topic string (set from `idea` or `topic` in the request). */
  topic: string;
  tone: string;
  contentStyle: string;
  audience?: string;
  goal?: string;
  length?: string;
  locale?: string;
  mustInclude?: string | string[];
  mustAvoid?: string | string[];
  /** Long-form reference material for the writer (not validated as literal phrases in the post). */
  sourceContext?: string | string[];
  cta?: string;
  emojiPolicy?: string;
  hashtagPolicy?: string;
  source?: string;
  templateId?: string;
  templateFields?: Record<string, unknown>;
};

export type NormalizedTextPostIntake = {
  topic: string;
  tone: string;
  contentStyle: string;
  audience?: string;
  goal?: string | null;
  length: 'short' | 'medium' | 'long';
  locale: string;
  mustInclude: string[];
  mustAvoid: string[];
  /** Document excerpts / summaries — use for facts, do not paste verbatim into the post. */
  sourceContext: string[];
  cta?: string;
  emojiPolicy: 'none' | 'minimal' | 'normal';
  hashtagPolicy: 'none' | 'few' | 'normal';
  templateId?: string;
};

export type PostBrief = {
  working_title: string;
  one_line_positioning: string;
  audience: { description: string; confidence: 'high' | 'medium' | 'low' };
  angle: string;
  key_points: string[];
  structure_plan: string[];
  tone_execution: string[];
  voice_constraints: string[];
  cta: { text?: string; assumed: boolean };
  assumptions: string[];
  safety_flags: string[];
  hashtags_suggestion: string[];
  link_placeholders: string[];
};

export type WriterOutput = {
  post_text: string;
  hook_line: string;
  cta_line: string;
  variants?: string[];
};

export type ValidationResult = {
  ok: boolean;
  issues: string[];
};

export type PipelineArtifacts = {
  normalized: NormalizedTextPostIntake;
  brief: PostBrief;
  draft: WriterOutput;
  final: { postText: string; hookLine: string; ctaLine: string; variants?: string[] };
  validation: ValidationResult;
};
