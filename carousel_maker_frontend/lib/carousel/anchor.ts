'use client';

import type { ElementNode } from '@vb/schema';
import { frameOf, pointOf, type Point } from './geometry';
import { Mover } from './mover';
import { elementFor, livePart, redraw } from './slides';
import { closeEdit, edit, nodeOf, useCarousel } from './store';
import { newKey } from './ids';

/** Where a text grows: the edge its anchor names stays where it is on the slide when its words need more or less room. */

const EDGE = { top: -1, middle: 0, bottom: 1 } as const;
export type Hold = { id: string; at: Point };

export function holdOf(id: string): Hold | null {
  const anchor = (nodeOf(id) as ElementNode | null)?.anchor;
  const el = elementFor(id);
  return anchor && el ? { id, at: pointOf(frameOf(el), { x: 0, y: EDGE[anchor] }) } : null;
}

/** Brings the edge back, inside the edit `key`. */
export function keepHold(hold: Hold | null, key: string, label: string, idleMs?: number): void {
  const { pageId } = useCarousel.getState();
  const anchor = hold && (nodeOf(hold.id) as ElementNode | null)?.anchor;
  if (!hold || !anchor || !pageId) return;
  redraw(pageId, true);
  const part = livePart(hold.id);
  if (!part) return;
  const f = frameOf(part.el);
  const now = pointOf(f, { x: 0, y: EDGE[anchor] });
  // Only along the height of the text: how wide it is, is another matter.
  const [s, c] = [Math.sin((f.angle * Math.PI) / 180), Math.cos((f.angle * Math.PI) / 180)];
  const d = (hold.at.x - now.x) * -s + (hold.at.y - now.y) * c;
  if (Math.abs(d) < 0.05) return;
  const mover = new Mover(part);
  mover.to(-s * d, c * d);
  edit(mover.ops(), { label, key, ...(idleMs ? { idleMs } : {}) });
}

/** A change of the look of a text that may change its height. `key`: joins the changes of one slider. */
export function anchored(id: string, key: string | undefined, label: string, change: (opts: { label: string; key?: string }) => void): void {
  const hold = holdOf(id);
  const own = key ?? (hold ? `anchor:${newKey()}` : undefined);
  change({ label, ...(own ? { key: own } : {}) });
  if (hold && own) keepHold(hold, own, label);
  if (hold && !key && own) closeEdit(own);
}
