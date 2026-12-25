import { z } from 'zod';
import { FADES } from '../patterns.ts';

/** A background layer as the model writes it: unused fields are null. Code maps it to a BackgroundLayer (invalid layers are dropped). */
export const BackgroundLayerLlmSchema = z.object({
  type: z.enum(['solid', 'gradient', 'dots', 'pattern', 'texture', 'overlay', 'image']),
  /** A pattern, a texture or a ready gradient by its name; a gradient without one has `from`, `to` and `angle`. */
  name: z.string().nullable(),
  color: z.string().nullable(),
  angle: z.number().nullable(),
  from: z.string().nullable(),
  to: z.string().nullable(),
  gap: z.number().nullable(),
  opacity: z.number().nullable(),
  /** A pattern: how large it is (1 as it is), and the side or corner where it goes away. */
  scale: z.number().nullable(),
  fade: z.enum(FADES).nullable(),
  /** An image layer: the asset id it was given and "x,y" (0–1) of the point to keep in view. */
  asset: z.string().nullable(),
  focus: z.string().nullable(),
}).strict();
export type BackgroundLayerLlm = z.infer<typeof BackgroundLayerLlmSchema>;

const DesignPageLlmSchema = z.object({
  role: z.enum(['cover', 'content', 'closing']),
  /** Zones, y-ranges and height arithmetic, written before the html. Code clips it to 1,200 characters. */
  layoutPlan: z.string(),
  html: z.string(),
  background: z.array(BackgroundLayerLlmSchema),
  /** The call to action or swipe cue code draws on the right of the footer (≤ 5 words, ≤ 32 characters; longer is dropped). */
  footerNote: z.string().nullable(),
}).strict();

/** A restyled design: the HTML of every page. */
export const DesignLlmSchema = z.object({
  pages: z.array(DesignPageLlmSchema).min(1),
  usedFactIds: z.array(z.string()),
}).strict();
export type DesignLlm = z.infer<typeof DesignLlmSchema>;
