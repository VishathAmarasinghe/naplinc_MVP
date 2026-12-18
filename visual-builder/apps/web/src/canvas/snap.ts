import { CANVAS } from '@vb/schema';
import type { Rect } from './bridge.ts';

/** Margins (64px) and centre lines of the 1080×1350 page. */
export const GUIDES = { x: [64, 540, 1016], y: [64, 675, 1286] };

export type SnapGuide = { axis: 'x' | 'y'; at: number };

/** The shift that puts the nearest of `edges` on a guide within `threshold`, or null. */
function nearest(edges: number[], guides: readonly number[], threshold: number): { d: number; at: number } | null {
  let best: { d: number; at: number } | null = null;
  for (const e of edges) {
    for (const g of guides) {
      const d = g - e;
      if (Math.abs(d) <= threshold && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, at: g };
    }
  }
  return best;
}

/** Snaps the rect's left/centre/right to the x guides and top/middle/bottom to the y guides. */
export function snap(rect: Rect, threshold = 8): { x: number; y: number; guides: SnapGuide[] } {
  const gx = nearest([rect.x, rect.x + rect.w / 2, rect.x + rect.w], GUIDES.x, threshold);
  const gy = nearest([rect.y, rect.y + rect.h / 2, rect.y + rect.h], GUIDES.y, threshold);
  const guides: SnapGuide[] = [];
  if (gx) guides.push({ axis: 'x', at: gx.at });
  if (gy) guides.push({ axis: 'y', at: gy.at });
  return { x: rect.x + (gx?.d ?? 0), y: rect.y + (gy?.d ?? 0), guides };
}

/** One edge (the width handle's right edge) snapped to the guides of its axis. */
export function snapEdge(value: number, axis: 'x' | 'y', threshold = 8): { at: number; guide: SnapGuide | null } {
  const g = nearest([value], GUIDES[axis], threshold);
  return g ? { at: g.at, guide: { axis, at: g.at } } : { at: value, guide: null };
}

/** Keeps at least `minVisible` px of the rect on the page on each axis. */
export function clampOnPage(rect: Rect, minVisible = 40): Rect {
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  return {
    ...rect,
    x: clamp(rect.x, minVisible - rect.w, CANVAS.w - minVisible),
    y: clamp(rect.y, minVisible - rect.h, CANVAS.h - minVisible),
  };
}
