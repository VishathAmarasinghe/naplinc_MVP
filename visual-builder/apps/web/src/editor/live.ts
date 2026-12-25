import type { Operation } from '@vb/schema';
import { closeEdit, edit, useEditor } from './store.ts';

/** For a slider or colour field of a panel: every step shows at once, and all of them together are one undo step. */
const KEY = 'panel';
export const live = (ops: Operation[]): void => { edit(ops, { key: KEY, idleMs: 600_000 }); };
export const commit = (label: string): void => closeEdit(KEY, label);
// A slider that goes away while it is held (another page, another part) never reports its end.
useEditor.subscribe((now, was) => { if (now.pageId !== was.pageId || now.chosen !== was.chosen) closeEdit(KEY); });
