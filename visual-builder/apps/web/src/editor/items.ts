import type { BlockNode } from '@vb/schema';
import { canRemove, listOfItem } from '../panels/blockOps.ts';
import { edit, nodeOf, notify, selectItem } from './store.ts';

/** Single items of an infographic block: a bar, a step, a row. */

/** The item of this block under a point of the page. */
export function itemAt(doc: Document, block: Element | null, p: { x: number; y: number }): string | null {
  for (const el of doc.elementsFromPoint(p.x, p.y)) {
    const item = el.closest('[data-vb-item]');
    if (item && block?.contains(item)) return item.getAttribute('data-vb-item');
  }
  return null;
}

export function removeItem(id: string, item: string): void {
  const block = nodeOf(id) as BlockNode | null;
  const at = block?.type === 'block' ? listOfItem(block, item) : null;
  if (!block || !at) return;
  if (!canRemove(block, at.path)) { notify('This needs all the items it has.'); return; }
  selectItem(id, null);
  edit([{ op: 'blockItem', id, path: at.path, action: 'remove', itemId: item }], { label: 'Remove item' });
}
