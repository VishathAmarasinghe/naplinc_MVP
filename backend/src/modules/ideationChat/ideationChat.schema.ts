import { z } from 'zod';

export const ideationChatMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1),
  createdAt: z.string(),
  followUpSuggestions: z.array(z.string()).optional(),
});

export type IdeationChatMessageDto = z.infer<typeof ideationChatMessageSchema>;

export const ideationChatExtractedContextSchema = z.object({
  topic: z.string().nullable(),
  audience: z.string().nullable(),
  mainInsight: z.string().nullable(),
  tone: z.string().nullable(),
  hookIdeas: z.array(z.string()),
});

export type IdeationChatExtractedContextDto = z.infer<typeof ideationChatExtractedContextSchema>;

export const ideationChatDevelopedSummarySchema = z.object({
  overview: z.string().min(1),
  points: z.array(z.string().min(1)).min(1),
});

export type IdeationChatDevelopedSummaryDto = z.infer<typeof ideationChatDevelopedSummarySchema>;

export const ideationChatReplyLlmSchema = z.object({
  content: z.string().min(1),
  followUpSuggestions: z.array(z.string().min(1)).max(6),
});

export const ideationChatContextLlmSchema = z.object({
  topic: z.string().nullable(),
  audience: z.string().nullable(),
  mainInsight: z.string().nullable(),
  tone: z.string().nullable(),
  hookIdeas: z.array(z.string()).max(5),
});

export const ideationChatReadinessLlmSchema = z.object({
  readinessScore: z.number().min(0).max(1),
  generationReady: z.boolean(),
  reason: z.string().nullable(),
});

/** Context extraction + readiness in one call (fewer round-trips per chat turn). */
export const ideationChatTurnStateLlmSchema = z.object({
  topic: z.string().nullable(),
  audience: z.string().nullable(),
  mainInsight: z.string().nullable(),
  tone: z.string().nullable(),
  hookIdeas: z.array(z.string()).max(5),
  readinessScore: z.number().min(0).max(1),
  generationReady: z.boolean(),
  reason: z.string().nullable(),
  followUpSuggestions: z.array(z.string().min(1)).max(4),
});

export const ideationChatDevelopedSummaryLlmSchema = z.object({
  overview: z.string().min(40).max(900),
  points: z.array(z.string().min(1)).min(4).max(8),
});

export const ideationChatDraftLlmSchema = z.object({
  post_text: z.string().min(1),
  hook_line: z.string().min(1),
  cta_line: z.string().nullable(),
});

export const ideationChatConversationSummaryLlmSchema = z.object({
  summary: z.string().min(80).max(5000),
});

export const sendMessageBodySchema = z.object({
  content: z.string().min(1).max(8000),
});

export const regenerateIntoRunBodySchema = z.object({
  runId: z.string().uuid(),
});

export const ideationChatGenerateBodySchema = z.object({
  sessionId: z.string().uuid().optional(),
});
