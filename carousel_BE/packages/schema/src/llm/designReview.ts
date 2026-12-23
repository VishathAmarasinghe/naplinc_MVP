import { z } from 'zod';

const Score = z.number().int().min(1).max(5);

export const DESIGN_REVIEW_AREAS = ['hierarchy', 'focus', 'balance', 'typography', 'spacing', 'polish'] as const;

export const DesignFindingSchema = z.object({
  priority: z.enum(['P0', 'P1', 'P2']).describe('P0 broken, P1 clearly weak, P2 polish.'),
  pageId: z.string().describe('Page id, e.g. "p1".'),
  partId: z.string().nullable().describe('Part id from the outline, or null for the page as a whole.'),
  problem: z.string().describe('The problem as a designer would say it.'),
  fix: z.string().describe('One concrete fix in terms of the design: a size from the scale, a width, a gap, an alignment or a position.'),
  needsUser: z.boolean().describe('true when only the user can fix it: a missing or placeholder photo, missing content or facts. The design agent cannot upload images or write new copy.'),
}).strict();
export type DesignFinding = z.infer<typeof DesignFindingSchema>;

/** The design reviewer's output (strict: no optional fields). Pass or fail is decided by code, not by the model. */
export const DesignReviewLlmSchema = z.object({
  scores: z.object({ hierarchy: Score, focus: Score, balance: Score, typography: Score, spacing: Score, polish: Score }).strict(),
  findings: z.array(DesignFindingSchema).max(6),
  summary: z.string(),
}).strict();
export type DesignReviewLlm = z.infer<typeof DesignReviewLlmSchema>;
export type DesignReviewScores = DesignReviewLlm['scores'];
