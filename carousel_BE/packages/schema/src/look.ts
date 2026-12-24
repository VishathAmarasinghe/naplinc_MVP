import { z } from 'zod';
import { FontChoiceSchema } from './fonts.ts';
import { PaletteColorsSchema } from './palettes.ts';

/**
 * What a user may decide about the look of a carousel before it is made (docs/carousel-plan.md 3.3). Everything may be left
 * out: the designer then decides, with the brand's name and handle.
 */
export const LookChoicesSchema = z.object({
  /** `only`: every look is led by a template. `none`: no template is used at all, not even a part of one. */
  templates: z.enum(['auto', 'only', 'none']).optional(),
  /** A template the user named, by folder name: at least one look is led by it. */
  template: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60).optional(),
  colors: PaletteColorsSchema.optional(),
  fonts: z.object({ heading: FontChoiceSchema.optional(), body: FontChoiceSchema.optional() }).strict().optional(),
  name: z.string().trim().min(1).max(40).optional(),
  /** "" for a carousel without a handle. */
  handle: z.string().trim().max(40).optional(),
  /** An asset of the project, with its size. */
  logo: z.object({ asset: z.string().min(1), width: z.number().positive(), height: z.number().positive() }).strict().optional(),
}).strict();
export type LookChoices = z.infer<typeof LookChoicesSchema>;
export type LogoAsset = NonNullable<LookChoices['logo']>;
