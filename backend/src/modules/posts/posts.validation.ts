import { z } from 'zod';
import { POST_TEXT_STORE_MAX } from './postRules';

/** Postgres cannot store the NUL character. Line breaks are kept as browsers count them. */
const cleanText = z
  .string()
  .max(POST_TEXT_STORE_MAX, 'The text can be at most 10,000 characters long.')
  .transform((text) => text.replace(/\u0000/g, '').replace(/\r\n?/g, '\n'));

const revision = z.number({ required_error: 'The revision is missing.' }).int().min(0);

export const createPostSchema = z.object({ planItemId: z.string().min(1).nullish() });

export const openRunSchema = z.object({
  runId: z.string({ required_error: 'The generated text is missing.' }).min(1),
  text: cleanText.optional(),
  planItemId: z.string().min(1).nullish().transform((id) => id ?? undefined),
});

export const savePostSchema = z.object({
  revision,
  text: cleanText.optional(),
  media: z
    .array(
      z.object({
        assetId: z.string().min(1),
        altText: z.string().max(4000, 'An image description can be at most 4,000 characters long.').default(''),
      })
    )
    .max(100)
    .optional(),
  mediaTitle: z.string().max(200, 'The title can be at most 200 characters long.').nullable().optional(),
  profileId: z.string().min(1).nullable().optional(),
  statusId: z.string().min(1).optional(),
});
export type SavePostInput = z.infer<typeof savePostSchema>;

export const restoreSchema = z.object({ revision });

const time = z
  .string()
  .datetime({ offset: true, message: 'A date is not valid.' })
  .transform((value) => new Date(value));

const cursor = z.string().transform((value, ctx) => {
  const [at, id] = value.split('_');
  const updatedAt = new Date(at);
  if (!id || Number.isNaN(updatedAt.getTime())) {
    ctx.addIssue({ code: 'custom', message: 'The page is not valid.' });
    return z.NEVER;
  }
  return { updatedAt, id };
});

export const listPostsSchema = z.object({
  search: z.string().trim().max(200).optional(),
  statusId: z.string().optional(),
  authorId: z.string().optional(),
  profileId: z.string().optional(),
  from: time.optional(),
  to: time.optional(),
  archived: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  cursor: cursor.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type ListPostsInput = z.infer<typeof listPostsSchema>;

export const boardSchema = z.object({
  authorId: z.string().optional(),
  profileId: z.string().optional(),
  waiting: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  perColumn: z.coerce.number().int().min(1).max(300).default(30),
});
export type BoardInput = z.infer<typeof boardSchema>;

export const placeSchema = z.object({
  statusId: z.string().min(1),
  /** The card directly above the new place; null for the top. */
  belowId: z.string().min(1).nullable(),
});
export type PlaceInput = z.infer<typeof placeSchema>;

export const commentSchema = z.object({
  text: z
    .string()
    .transform((text) => text.replace(/\u0000/g, '').trim())
    .pipe(
      z
        .string()
        .min(1, 'Write a comment first.')
        .max(2000, 'A comment can be at most 2,000 characters long.')
    ),
  parentId: z.string().min(1).nullish().transform((id) => id ?? undefined),
});

export const resolveSchema = z.object({ resolved: z.boolean() });

export const importSchema = z.object({
  files: z
    .array(z.object({ name: z.string().min(1).max(300), content: z.string() }))
    .min(1, 'Choose a file first.')
    .max(100, 'At most 100 files can be uploaded at once.'),
  dryRun: z.boolean(),
});
