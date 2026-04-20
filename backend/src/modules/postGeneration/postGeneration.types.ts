/** Raw request body from the client (camelCase). */
export type TextPostIntakeRaw = {
  topic: string;
  tone: string;
  contentStyle: string;
  audience?: string;
  goal?: string;
  length?: string;
  locale?: string;
  mustInclude?: string | string[];
  mustAvoid?: string | string[];
  cta?: string;
  emojiPolicy?: string;
  hashtagPolicy?: string;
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
  cta?: string;
  emojiPolicy: 'none' | 'minimal' | 'normal';
  hashtagPolicy: 'none' | 'few' | 'normal';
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
