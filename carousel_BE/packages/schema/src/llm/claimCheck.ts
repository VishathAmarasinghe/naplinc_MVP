import { z } from 'zod';
import { ClaimVerdictSchema } from '../agent.ts';

/** The claim check as the model writes it (strict: no optional fields). Verdicts on numbers are code's and come first. The reason is
 * written before the verdict, so the verdict follows from the claim it names. */
export const ClaimCheckLlmSchema = z.object({
  texts: z.array(z.object({
    partId: z.string(), reason: z.string(), verdict: ClaimVerdictSchema, suggestion: z.string().nullable(),
  }).strict()),
  missingItems: z.array(z.string()),
  mustIncludeMissing: z.array(z.string()),
}).strict();
export type ClaimCheckLlm = z.infer<typeof ClaimCheckLlmSchema>;
