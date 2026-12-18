import { findNode } from '@vb/ops';
import type { Design, Operation } from '@vb/schema';
import type { Rect } from './bridge.ts';

/** The sibling to drop after (null = first) for a pointer along the parent's axis. The dragged node is ignored. */
export function dropAfterId(siblings: { id: string; rect: Rect }[], pointer: { x: number; y: number }, axis: 'x' | 'y', draggedId: string): string | null {
  const others = siblings.filter((s) => s.id !== draggedId);
  const p = axis === 'x' ? pointer.x : pointer.y;
  let after: string | null = null;
  for (const s of others) {
    const mid = axis === 'x' ? s.rect.x + s.rect.w / 2 : s.rect.y + s.rect.h / 2;
    if (p < mid) return after;
    after = s.id;
  }
  return after;
}

const isFree = (n: unknown) => (n as { position?: unknown }).position !== undefined;

/** One step among the laid-out siblings (free parts are skipped); null at either end, for the page root and for free parts. */
export function arrowMove(design: Design, nodeId: string, dir: 'prev' | 'next'): Operation | null {
  const hit = findNode(design, nodeId);
  if (!hit || !hit.parent || isFree(hit.node)) return null;
  const laid = (hit.parent.children ?? []).filter((c) => !isFree(c));
  const i = laid.findIndex((c) => c.id === nodeId);
  if (dir === 'prev') {
    if (i <= 0) return null;
    return { op: 'move', id: nodeId, parentId: hit.parent.id, afterId: i >= 2 ? laid[i - 2]!.id : null };
  }
  if (i >= laid.length - 1) return null;
  return { op: 'move', id: nodeId, parentId: hit.parent.id, afterId: laid[i + 1]!.id };
}

/** The id the node currently sits after among its laid-out siblings (null when first). */
export function currentAfterId(design: Design, nodeId: string): string | null {
  const hit = findNode(design, nodeId);
  if (!hit?.parent) return null;
  const laid = (hit.parent.children ?? []).filter((c) => !isFree(c));
  const i = laid.findIndex((c) => c.id === nodeId);
  return i > 0 ? laid[i - 1]!.id : null;
}
