import { z } from 'zod';


/** Argument schemas of the chat agent's tools (strict: no optional fields). */
export const ReadDesignArgsSchema = z.object({}).strict();
export type ReadDesignArgs = z.infer<typeof ReadDesignArgsSchema>;

export const ReadPartArgsSchema = z.object({ id: z.string().describe('Part id from the outline, e.g. "n2".') }).strict();
export type ReadPartArgs = z.infer<typeof ReadPartArgsSchema>;

export const CheckLayoutArgsSchema = z.object({ pages: z.array(z.string()).describe('Page ids to check; [] checks every page.') }).strict();
export type CheckLayoutArgs = z.infer<typeof CheckLayoutArgsSchema>;

export const ScreenshotArgsSchema = z.object({
  pageId: z.string().describe('Page id, e.g. "p1".'),
  detail: z.enum(['low', 'high']).describe('low for an overall look; high to inspect small details.'),
  hideText: z.boolean().describe('true hides all text, to judge the background and images alone.'),
}).strict();
export type ScreenshotArgs = z.infer<typeof ScreenshotArgsSchema>;

export const UndoLastVersionArgsSchema = z.object({}).strict();
export type UndoLastVersionArgs = z.infer<typeof UndoLastVersionArgsSchema>;

export const RestyleArgsSchema = z.object({
  instruction: z.string().describe('The new look in the user\'s words, e.g. "bold editorial, dark" or "softer, more white space".'),
}).strict();
export type RestyleArgs = z.infer<typeof RestyleArgsSchema>;
