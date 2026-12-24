import type { Node, Operation } from '@vb/schema';
import { isElement } from './tree.ts';

/** The node field an op touches, for lock checks; null when the op is not about one node field. */
export function touchedField(op: Operation): string | null {
  switch (op.op) {
    case 'set': return op.path;
    case 'setRuns': return 'runs';
    case 'move': case 'free': case 'attach': return 'position';
    case 'blockItem': return `data.${op.path ?? 'items'}`;
    default: return null;
  }
}

/** Field F is covered by lock L when one is the other or a parent path of it. */
export function fieldMatches(field: string, lock: string): boolean {
  return field === lock || field.startsWith(lock + '.') || lock.startsWith(field + '.');
}

/** How the editor handles a part, not how it looks: setting one of these is no hand edit the agent must keep. */
const EDITOR_FIELDS = new Set(['name', 'hidden', 'pinned', 'group', 'anchor', 'link', 'over', 'brand']);
export const isEditorField = (field: string): boolean => EDITOR_FIELDS.has(field);

/**
 * Every field that decides where a part stands. They count as one lock: a part the user placed by `move` must not be moved
 * back by the agent through `left`, or the other way round.
 */
const PLACEMENT = /^(position|move)(\.|$)|^style\.(left|top|right|bottom|transform|margin(-(left|top|right|bottom))?)$|^attrs\.(x|y|x1|y1|x2|y2|cx|cy|dx|dy|transform)$/;
export const isPlacement = (field: string): boolean => PLACEMENT.test(field);

export function isLocked(node: Node, field: string): boolean {
  return !!node.pinned || (node.locked ?? []).some((lock) => fieldMatches(field, lock) || (isPlacement(field) && isPlacement(lock)));
}

export function subtreeHasLock(node: Node): boolean {
  if (node.pinned || (node.locked ?? []).length > 0) return true;
  return isElement(node) && (node.children ?? []).some(subtreeHasLock);
}
