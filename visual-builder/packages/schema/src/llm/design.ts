import { z } from 'zod';

/** A background layer as the model writes it: unused fields are null. Code maps it to a BackgroundLayer (invalid layers are dropped). */
export const BackgroundLayerLlmSchema = z.object({
  type: z.enum(['solid', 'gradient', 'dots', 'overlay']),
  color: z.string().nullable(),
  angle: z.number().nullable(),
  from: z.string().nullable(),
  to: z.string().nullable(),
  gap: z.number().nullable(),
  opacity: z.number().nullable(),
}).strict();
export type BackgroundLayerLlm = z.infer<typeof BackgroundLayerLlmSchema>;

/** One concept's design (nodes design, design_page, restyle): HTML or smart-block JSON per page. */
export const DesignLlmSchema = z.object({
  pages: z.array(z.object({
    role: z.enum(['cover', 'content', 'closing']),
    html: z.string().nullable(),
    blockJson: z.string().nullable(),
    background: z.array(BackgroundLayerLlmSchema),
  }).strict()).min(1),
  usedFactIds: z.array(z.string()),
}).strict();
export type DesignLlm = z.infer<typeof DesignLlmSchema>;
