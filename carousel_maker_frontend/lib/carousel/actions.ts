'use client';

import { endNudge } from './gestures';
import type { ElementNode, Operation } from '@vb/schema';
import { nameOf } from './slides';
import { edit, nodeOf, select } from './store';
import { stopTyping } from './typing';

export function deletePart(id: string): void {
  endNudge();
  stopTyping();
  const label = `Delete ${nameOf(id)}`;
  select(null);
  edit([{ op: 'delete', id }], { label });
}

/** Shifted by hand from the place that its row, stack or line gives it. */
export function isShifted(id: string): boolean {
  const node = nodeOf(id) as ElementNode | null;
  return !!(node?.move && (node.move.x || node.move.y)) || (node?.style?.position === 'relative' && !!(parseFloat(node.style.left ?? '') || parseFloat(node.style.top ?? '')));
}

export function backToPlace(id: string): void {
  endNudge();
  const paths = nodeOf(id)?.move ? ['move'] : ['style.position', 'style.left', 'style.top'];
  edit(paths.map((path): Operation => ({ op: 'set', id, path, value: undefined })), { label: `${nameOf(id)} back to its place` });
}
