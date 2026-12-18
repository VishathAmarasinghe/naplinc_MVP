import { z } from 'zod';

/** The brief as the model writes it (node brief). Code fixes format and pages and lowercases the tags. */
export const BriefLlmSchema = z.object({
  audience: z.string().min(1),
  coreMessage: z.string().min(1).max(140),
  angle: z.string(),
  tone: z.string(),
  format: z.enum(['single', 'carousel']),
  pages: z.number().int().nullable(),
  mustInclude: z.array(z.string()),
  strategyHints: z.array(z.string()),
  missing: z.object({ question: z.string().min(1), reason: z.string() }).strict().nullable(),
  topicTags: z.array(z.string().min(1)).min(1),
}).strict();
export type BriefLlm = z.infer<typeof BriefLlmSchema>;
