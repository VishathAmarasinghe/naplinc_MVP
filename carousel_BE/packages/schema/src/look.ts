import { z } from 'zod';
import { FontChoiceSchema } from './fonts.ts';
import { GRADIENTS } from './gradients.ts';
import { PaletteColorsSchema } from './palettes.ts';
import { PATTERNS, TEXTURES } from './patterns.ts';

/** A background from the panels, by its name; `plain`: the background colour alone. */
export const GROUND_KINDS = ['plain', 'gradient', 'pattern', 'texture'] as const;
const GROUND_NAMES: Record<(typeof GROUND_KINDS)[number], string[]> = { plain: [''], gradient: GRADIENTS.map((g) => g.slug), pattern: PATTERNS.map((p) => p.slug), texture: TEXTURES.map((t) => t.slug) };
export const GroundChoiceSchema = z.object({ kind: z.enum(GROUND_KINDS), name: z.string().max(40) }).strict()
  .refine((g) => GROUND_NAMES[g.kind].includes(g.name), { message: 'there is no background of this name' });
export type GroundChoice = z.infer<typeof GroundChoiceSchema>;

const pictureShape = () => z.object({ asset: z.string().min(1), width: z.number().positive(), height: z.number().positive() }).strict();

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
  logo: pictureShape().optional(),
  /** The same background on every slide of every look. */
  background: GroundChoiceSchema.optional(),
  /** The photo of who signs, an asset of the project; false: not in this carousel. Left out, it is the one of the brand. */
  photo: z.union([z.literal(false), pictureShape()]).optional(),
}).strict();
export type LookChoices = z.infer<typeof LookChoicesSchema>;
export type LogoAsset = NonNullable<LookChoices['logo']>;
