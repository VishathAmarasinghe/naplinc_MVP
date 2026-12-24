'use client';

import { CANVAS } from '@vb/schema';
import { around, frameOf, unionOf, type Box } from './geometry';
import { adjust } from './gestures';
import { Mover } from './mover';
import { nameAll } from './slides';

/** Lining parts up: one part to the slide, several to each other. */

export type Edge = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
const PLACE: Record<Edge, ['x' | 'y', number]> = { left: ['x', 0], center: ['x', 0.5], right: ['x', 1], top: ['y', 0], middle: ['y', 0.5], bottom: ['y', 1] };
const size = { x: 'w', y: 'h' } as const;
const SLIDE: Box = { x: 0, y: 0, w: CANVAS.w, h: CANVAS.h };

export function align(ids: string[], edge: Edge, toSlide = ids.length === 1): void {
  const [axis, share] = PLACE[edge];
  adjust(ids, `Align ${nameAll(ids)}`, (parts) => {
    const boxes = parts.map((p) => around(frameOf(p.el)));
    const all = unionOf(boxes);
    const to = toSlide ? SLIDE : all;
    return parts.flatMap((p, i) => {
      // To the slide, several parts go as one, with their distances.
      const b = toSlide ? all : boxes[i]!;
      const d = to[axis] + to[size[axis]] * share - (b[axis] + b[size[axis]] * share);
      const m = new Mover(p);
      m.to(axis === 'x' ? d : 0, axis === 'y' ? d : 0);
      return m.ops();
    });
  });
}

/** Where boxes go so that the distances between them are equal; the first and the last stay. */
export function evenly(boxes: Box[], axis: 'x' | 'y'): number[] {
  const len = size[axis];
  const order = boxes.map((b, i) => ({ b, i })).sort((p, q) => p.b[axis] + p.b[len] / 2 - (q.b[axis] + q.b[len] / 2));
  const [first, last] = [order[0]!.b, order.at(-1)!.b];
  const gap = (last[axis] + last[len] - first[axis] - boxes.reduce((n, b) => n + b[len], 0)) / (boxes.length - 1);
  const out: number[] = [];
  let at = first[axis];
  for (const { b, i } of order) { out[i] = at - b[axis]; at += b[len] + gap; }
  return out;
}

export function spread(ids: string[], axis: 'x' | 'y'): void {
  adjust(ids, `Spread ${nameAll(ids)}`, (parts) => {
    if (parts.length < 3) return [];
    const by = evenly(parts.map((p) => around(frameOf(p.el))), axis);
    return parts.flatMap((p, i) => { const m = new Mover(p); m.to(axis === 'x' ? by[i]! : 0, axis === 'y' ? by[i]! : 0); return m.ops(); });
  });
}
