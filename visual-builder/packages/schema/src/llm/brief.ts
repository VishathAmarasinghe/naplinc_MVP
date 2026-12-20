import { z } from 'zod';
import { CONTENT_SHAPES, HOOK_MAX_CHARS, STRATEGIES } from '../constants.ts';

/** The brief as the model writes it (node brief, prompt v2). Code fixes platform, format and pages and lowercases the tags. */
export const BriefLlmSchema = z.object({
  platform: z.string(),
  audience: z.string().min(1),
  contentShape: z.enum(CONTENT_SHAPES),
  items: z.array(z.string()).nullable(),
  coreMessage: z.string().min(1).max(140),
  angle: z.string(),
  hookOptions: z.array(z.object({ text: z.string().min(1).max(HOOK_MAX_CHARS), basis: z.string() }).strict()).length(3),
  tone: z.string(),
  format: z.enum(['single', 'carousel']),
  pages: z.number().int().nullable(),
  mustInclude: z.array(z.string()),
  strategyHints: z.array(z.enum(STRATEGIES)),
  missing: z.object({ question: z.string().min(1), reason: z.string() }).strict().nullable(),
  topicTags: z.array(z.string().min(1)).min(1),
}).strict();
export type BriefLlm = z.infer<typeof BriefLlmSchema>;
