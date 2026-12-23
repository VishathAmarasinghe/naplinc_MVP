import { z } from 'zod';

/** Edit operations as the model writes them (strict: every field present, null for "none"). */
export const LlmOpSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('set'), id: z.string(), path: z.string(), valueJson: z.string() }).strict(),
  z.object({
    op: z.literal('setRuns'), id: z.string(),
    runs: z.array(z.object({
      text: z.string(), mark: z.enum(['primary', 'accent']).nullable(), bold: z.boolean().nullable(), italic: z.boolean().nullable(),
    }).strict()),
  }).strict(),
  z.object({ op: z.literal('delete'), id: z.string() }).strict(),
  z.object({ op: z.literal('move'), id: z.string(), parentId: z.string(), afterId: z.string().nullable() }).strict(),
  z.object({ op: z.literal('setToken'), name: z.string(), value: z.string() }).strict(),
  z.object({
    op: z.literal('blockItem'), id: z.string(), path: z.string(), action: z.enum(['add', 'remove', 'move']),
    itemId: z.string().nullable(), itemJson: z.string().nullable(), afterId: z.string().nullable(),
  }).strict(),
  /** Redraw a selected SVG or decorative group from new HTML (sanitised and converted by code; fresh ids). */
  z.object({ op: z.literal('replaceHtml'), id: z.string(), html: z.string() }).strict(),
]);
export type LlmOp = z.infer<typeof LlmOpSchema>;

export const ApplyEditArgsSchema = z.object({
  summary: z.string().describe('One short line saying what this edit does, e.g. "Bigger, bolder headline".'),
  ops: z.array(LlmOpSchema),
}).strict();
export type ApplyEditArgs = z.infer<typeof ApplyEditArgsSchema>;
