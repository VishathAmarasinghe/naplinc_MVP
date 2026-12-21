import { z } from 'zod';

/** A background layer as the model writes it: unused fields are null. Code maps it to a BackgroundLayer (invalid layers are dropped). */
export const BackgroundLayerLlmSchema = z.object({
  type: z.enum(['solid', 'gradient', 'dots', 'overlay', 'image']),
  color: z.string().nullable(),
  angle: z.number().nullable(),
  from: z.string().nullable(),
  to: z.string().nullable(),
  gap: z.number().nullable(),
  opacity: z.number().nullable(),
  /** An image layer: the asset id it was given and "x,y" (0–1) of the point to keep in view. */
  asset: z.string().nullable(),
  focus: z.string().nullable(),
}).strict();
export type BackgroundLayerLlm = z.infer<typeof BackgroundLayerLlmSchema>;

const DesignPageLlmSchema = z.object({
  role: z.enum(['cover', 'content', 'closing']),
  /** Zones, y-ranges and height arithmetic, written before the html (prompt v3). Code clips it to 1,200 characters. */
  layoutPlan: z.string(),
  html: z.string().nullable(),
  blockJson: z.string().nullable(),
  background: z.array(BackgroundLayerLlmSchema),
  /** The call to action or swipe cue code draws on the right of the footer (≤ 5 words, ≤ 32 characters; longer is dropped). */
  footerNote: z.string().nullable(),
}).strict();

/** One concept's design (nodes design, design_page, restyle, fallback): HTML or smart-block JSON per page. */
export const DesignLlmSchema = z.object({
  pages: z.array(DesignPageLlmSchema).min(1),
  usedFactIds: z.array(z.string()),
}).strict();
export type DesignLlm = z.infer<typeof DesignLlmSchema>;

/** A fix round (prompt fix): the design fields plus what changed and what was left open. */
export const FixLlmSchema = z.object({
  pages: z.array(DesignPageLlmSchema).min(1),
  usedFactIds: z.array(z.string()),
  changes: z.array(z.string()),
  notFixed: z.array(z.object({ id: z.string(), reason: z.string() }).strict()),
}).strict();
export type FixLlm = z.infer<typeof FixLlmSchema>;

/**
 * The self-critique (prompt revise, vb4 P2.6): what a senior designer would change, keep or revise, and on revise the
 * whole revised page (pages is empty on keep).
 */
export const ReviseLlmSchema = z.object({
  critique: z.array(z.string()),
  verdict: z.enum(['keep', 'revise']),
  pages: z.array(DesignPageLlmSchema),
  usedFactIds: z.array(z.string()),
}).strict();
export type ReviseLlm = z.infer<typeof ReviseLlmSchema>;
