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

export function isLocked(node: Node, field: string): boolean {
  return (node.locked ?? []).some((lock) => fieldMatches(field, lock));
}

export function subtreeHasLock(node: Node): boolean {
  if ((node.locked ?? []).length > 0) return true;
  return isElement(node) && (node.children ?? []).some(subtreeHasLock);
}
