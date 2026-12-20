import { z } from 'zod';
import { PLATFORM_DEFAULT } from './constants.ts';

export const PlatformSchema = z.object({
  /** Display name filled into the prompts ("LinkedIn"). */
  name: z.string().min(1),
  /** Word budget per page (the wordBudget check). */
  maxWords: z.number().int().positive(),
  /** `{{platformNotes}}` in the design prompt. */
  designNotes: z.string().min(1),
}).strict();
export type Platform = z.infer<typeof PlatformSchema>;

/** workspace/platforms.json: platform slug → settings. Must hold the default platform. */
export const PlatformsSchema = z.record(z.string().regex(/^[a-z][a-z0-9-]*$/), PlatformSchema)
  .refine((p) => PLATFORM_DEFAULT in p, { message: `platforms.json must define "${PLATFORM_DEFAULT}"` });
export type Platforms = z.infer<typeof PlatformsSchema>;

/** Used when the workspace has no platforms.json (older workspaces, tests). Same values as workspace/platforms.json. */
export const DEFAULT_PLATFORMS: Platforms = {
  linkedin: {
    name: 'LinkedIn', maxWords: 70,
    designNotes: 'Readers are professionals scrolling a feed. An insight or a useful structure wins; a little more text is fine when it is well organised.',
  },
  instagram: {
    name: 'Instagram', maxWords: 45,
    designNotes: 'The image must work at a glance on a phone. Fewer words, bigger type, one strong visual idea; detail belongs in the caption.',
  },
};

/** The platform's settings; an unknown slug falls back to the default platform. */
export function platformOf(platforms: Platforms, slug: string | undefined): Platform & { slug: string } {
  const key = slug && platforms[slug] ? slug : PLATFORM_DEFAULT;
  return { slug: key, ...platforms[key]! };
}
