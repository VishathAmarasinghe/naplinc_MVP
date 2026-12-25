import type { Operation } from '@vb/schema';
import { isElementNode } from './part.ts';
import { elementFor, nameOf } from './slides.ts';
import { chainNow, edit } from './store.ts';

/** Changing places with the part before or after it, for parts that a row, stack or grid puts where they are. */
type Way = 'prev' | 'next';

/** Null at either end, and for parts with a place of their own. */
export function neighbourOps(id: string, way: Way): Operation | null {
  const inFlow = (x: string) => { const el = elementFor(x); return !!el && !el.namespaceURI?.endsWith('svg') && el.ownerDocument.defaultView!.getComputedStyle(el).position !== 'absolute'; };
  const parent = chainNow(id)[1];
  if (!parent || !isElementNode(parent) || !inFlow(id)) return null;
  const row = (parent.children ?? []).filter((c) => inFlow(c.id));
  const at = row.findIndex((c) => c.id === id);
  if (way === 'prev' ? at <= 0 : at >= row.length - 1) return null;
  return { op: 'move', id, parentId: parent.id, afterId: (way === 'next' ? row[at + 1] : row[at - 2])?.id ?? null };
}
export function moveInRow(id: string, way: Way): void {
  const op = neighbourOps(id, way);
  if (op) edit([op], { label: `Move ${nameOf(id)}` });
}
