import { z } from 'zod';
import { GHOSTWRITER_POST_TYPES } from './ghostwriter.constants';

const postTypeSchema = z.enum(
  GHOSTWRITER_POST_TYPES as unknown as [string, ...string[]]
);

export const ghostwriterSelectOptionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().optional(),
});

/** OpenAI structured output: optional fields must be `.nullable()`, not `.optional()`. */
export const ghostwriterSelectOptionLlmSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().nullable(),
});

export const ghostwriterQuestionSchema = z.object({
  id: z.string().min(1),
  prompt: z.string().min(1),
  inputType: z.enum(['text', 'text_with_suggestions', 'single_select', 'multi_select']),
  suggestions: z.array(z.string().min(1)).max(6).optional(),
  options: z.array(ghostwriterSelectOptionSchema).max(6).optional(),
  placeholder: z.string().optional(),
  allowCustomInput: z.boolean().optional(),
});

export const ghostwriterQuestionLlmSchema = z.object({
  id: z.string().min(1),
  prompt: z.string().min(1),
  inputType: z.enum(['text', 'text_with_suggestions', 'single_select', 'multi_select']),
  suggestions: z.array(z.string().min(1)).max(6).nullable(),
  options: z.array(ghostwriterSelectOptionLlmSchema).max(6).nullable(),
  placeholder: z.string().nullable(),
  allowCustomInput: z.boolean().nullable(),
});

export type GhostwriterQuestionDto = z.infer<typeof ghostwriterQuestionSchema>;
export type GhostwriterQuestionLlm = z.infer<typeof ghostwriterQuestionLlmSchema>;

export const ghostwriterAnswerSchema = z.object({
  questionId: z.string().min(1),
  prompt: z.string().min(1),
  value: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]),
});

export type GhostwriterAnswerDto = z.infer<typeof ghostwriterAnswerSchema>;

export const ghostwriterNextQuestionLlmSchema = z.object({
  done: z.boolean(),
  doneReason: z.string().nullable(),
  question: ghostwriterQuestionLlmSchema.nullable(),
});

export const ghostwriterStructuredContextLlmSchema = z.object({
  topic: z.string(),
  audience: z.array(z.string()),
  tone: z.string(),
  keyPoints: z.array(z.string()),
  lessonOrTakeaway: z.string().nullable(),
  hookAngle: z.string().nullable(),
  ctaIntent: z.string().nullable(),
  narrativeNotes: z.string().nullable(),
});

export const ghostwriterSummarySectionLlmSchema = z.object({
  title: z.string().min(1).max(80),
  detail: z.string().min(40).max(1500),
});

export const ghostwriterSummaryLlmSchema = z.object({
  overallSummary: z.string().min(80).max(900),
  sections: z.array(ghostwriterSummarySectionLlmSchema).min(5).max(8),
});

export const ghostwriterSummarySectionSchema = z.object({
  title: z.string().min(1),
  detail: z.string().min(1),
});

export const ghostwriterSummaryDtoSchema = z.object({
  overallSummary: z.string().min(1),
  sections: z.array(ghostwriterSummarySectionSchema).min(1),
  bullets: z.array(z.string().min(1)).optional(),
});

export type GhostwriterSummarySectionDto = z.infer<typeof ghostwriterSummarySectionSchema>;
export type GhostwriterSummaryDto = z.infer<typeof ghostwriterSummaryDtoSchema>;

export const ghostwriterDraftLlmSchema = z.object({
  post_text: z.string().min(1),
  hook_line: z.string().min(1),
  cta_line: z.string().nullable(),
});

export const createSessionBodySchema = z.object({
  postType: postTypeSchema,
});

export const coreIdeaBodySchema = z.object({
  coreIdea: z.string().min(1).max(8000),
});

export const submitAnswerBodySchema = z.object({
  questionId: z.string().min(1),
  prompt: z.string().min(1),
  value: z.union([z.string(), z.array(z.string())]),
});

export const summaryBodySchema = ghostwriterSummaryDtoSchema;
