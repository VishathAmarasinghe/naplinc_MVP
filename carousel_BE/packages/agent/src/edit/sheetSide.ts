import { sheetAfter } from '@vb/ops';
import { StyleSheetSchema, type Design, type Operation, type StyleSheet } from '@vb/schema';
import type { Storage } from '@vb/store';

const LOOK_OPS = new Set<Operation['op']>(['connect', 'setPalette', 'setTheme', 'setToken', 'setFont', 'setBackground']);
/** Sizes, corners and lines: the sheet follows when all slides have the new one. */
const SIZES = /^(style|attrs)\.(font-size|stroke-width|border.*)$/;

/** The style sheet that goes with a new look, by hand or by an agent, so that nobody draws on with the old one. `made`: the sheet a restyle wrote. */
export async function styleSheetAfter(store: Storage, projectId: string, { before, design, applied }: { before: Design; design: Design; applied: Operation[] }, made: StyleSheet | null = null): Promise<string | undefined> {
  if (!made && !applied.some((o) => LOOK_OPS.has(o.op) || (o.op === 'set' && SIZES.test(o.path)))) return undefined;
  let sheet = made;
  if (!sheet) {
    const buf = await store.readSide(projectId, 'styles');
    // A sheet that cannot be read is left alone.
    try { sheet = buf ? StyleSheetSchema.safeParse(JSON.parse(buf.toString('utf8'))).data ?? null : null; } catch { return undefined; }
  }
  const next = sheet && sheetAfter(sheet, before, design);
  return next ?? made ? JSON.stringify(next ?? made, null, 2) : undefined;
}
