import { z } from 'zod';
import { ColorSchema } from '@vb/schema';
import { BLOCK_TEXT } from '../charts/data.ts';
import { itemId, list, text } from '../common.ts';

export const TABLE_COLUMNS_MAX = 6;
export const TABLE_ROWS_MAX = 10;
export const COLUMN_WIDTH = [0.5, 4] as const;

export const TableColumnSchema = z.object({
  id: itemId, name: text(40),
  align: z.enum(['left', 'center', 'right']).optional(),
  /** Its part of the room, against the other columns; 1 when left out. */
  width: z.number().min(COLUMN_WIDTH[0]).max(COLUMN_WIDTH[1]).optional(),
  /** The column the eye should go to. */
  strong: z.literal(true).optional(),
}).strict();
export const TableRowSchema = z.object({ id: itemId, cells: z.array(text(80)).min(1).max(TABLE_COLUMNS_MAX) }).strict();

export const TableDataSchema = z.object({
  columns: list(TableColumnSchema, 1, TABLE_COLUMNS_MAX),
  rows: list(TableRowSchema, 1, TABLE_ROWS_MAX),
  /** The names of the columns are shown. */
  head: z.boolean(),
  note: text(120).nullable(),
  size: z.number().min(BLOCK_TEXT[0], `at least ${BLOCK_TEXT[0]}`).max(BLOCK_TEXT[1], `at most ${BLOCK_TEXT[1]}`),
  /** Room above and below the words of a cell, in px. */
  space: z.number().min(4).max(48),
  corners: z.number().min(0).max(40),
  ink: ColorSchema.optional(),
  /** Of the header, the marked column or the times; the palette's first when left out. */
  color: ColorSchema.optional(),
}).strict().superRefine((d, ctx) => {
  d.rows.forEach((r, i) => {
    if (r.cells.length !== d.columns.length) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['rows', i, 'cells'], message: `needs ${d.columns.length} cells, one for each column` });
  });
});
export type TableData = z.infer<typeof TableDataSchema>;

export const TABLE_STYLES = [
  { id: 'plain', name: 'Plain' }, { id: 'header', name: 'Coloured header' }, { id: 'striped', name: 'Striped rows' },
  { id: 'comparison', name: 'Comparison' }, { id: 'schedule', name: 'Schedule' }, { id: 'prices', name: 'Price list' },
] as const;
export type TableStyle = (typeof TABLE_STYLES)[number]['id'];

/** A cell that is only a tick or a cross is drawn as one, so that it looks the same in every font. */
export function markOf(cell: string): 'yes' | 'no' | null {
  const s = cell.trim();
  if (/^(✓|✔|✅)\ufe0f?$/.test(s)) return 'yes';
  return /^(✗|✘|✕|✖|❌)\ufe0f?$/.test(s) ? 'no' : null;
}
export const TICK = '✓';
export const CROSS = '✗';
