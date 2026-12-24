'use client';

import { around, frameOf, type Point } from './geometry';
import { Mover } from './mover';
import { Sizer, handlesFor, type Handle } from './sizer';
import { linesOf, snap, type Lines } from './snap';
import { livePart, nameOf, neighbours, redraw, refreshFrame } from './slides';
import { edit, nodeOf, useCarousel, useLive } from './store';

/** Moving, stretching and nudging the selected part. One gesture is one undo step. */

type Keys = { shift: boolean; free: boolean };
type Gesture = { id: string; pageId: string; step(d: Point, scale: number, keys: Keys): void; commit(): void };

let gesture: Gesture | null = null;
let nudge: { id: string; pageId: string; mover: Mover; d: Point; timer: ReturnType<typeof setTimeout> } | null = null;

/** Times of the last steps in ms, layout included; the test of plan phase 1 reads them. */
export const stepTimes: number[] = [];
const SNAP_PX = 6;

const linesFor = (id: string): Lines => linesOf(neighbours(id), useCarousel.getState().loaded?.sheet ?? null);

function finish(pageId: string, commit: () => void): void {
  useLive.setState({ busy: null, guides: [] });
  commit();
  redraw(pageId, true);
  refreshFrame();
}

export function startMove(id: string): boolean {
  endNudge();
  const { pageId } = useCarousel.getState();
  const part = livePart(id);
  if (!part || !pageId) return false;
  const box = around(frameOf(part.el));
  const lines = linesFor(id);
  useLive.setState({ busy: 'move', hover: null });
  const mover = new Mover(part);
  gesture = {
    id, pageId,
    step(d, scale, { shift, free }) {
      let { x, y } = d;
      const only = shift ? (Math.abs(x) > Math.abs(y) ? 'x' : 'y') : null;
      if (only === 'x') y = 0;
      if (only === 'y') x = 0;
      const s = free ? { dx: 0, dy: 0, guides: [] } : snap({ ...box, x: box.x + x, y: box.y + y }, lines, SNAP_PX / scale);
      if (only === 'x') s.dy = 0;
      if (only === 'y') s.dx = 0;
      mover.to(x + s.dx, y + s.dy);
      useLive.setState({ frame: frameOf(part.el), guides: only ? s.guides.filter((g) => g.axis === only) : s.guides });
    },
    commit: () => edit(mover.ops(), { label: `Move ${nameOf(id)}` }),
  };
  return true;
}

export function startSize(id: string, handle: Handle): boolean {
  endNudge();
  const { pageId } = useCarousel.getState();
  const [part, node] = [livePart(id), nodeOf(id)];
  if (!part || !node || !pageId) return false;
  const lines = linesFor(id);
  const ratioOnly = handlesFor(node, part.el).corners === 'ratio';
  useLive.setState({ busy: 'size', hover: null });
  const sizer = new Sizer(part, handle, ratioOnly);
  const f = sizer.start;
  const box = around(f);
  const edges = { x: handle.x ? [(handle.x + 1) / 2] : [], y: handle.y ? [(handle.y + 1) / 2] : [] };
  gesture = {
    id, pageId,
    step(d, scale, { shift, free }) {
      const ratio = handle.x !== 0 && handle.y !== 0 && (ratioOnly || shift);
      const to = { ...d };
      let guides: ReturnType<typeof snap>['guides'] = [];
      if (!free && !ratio && f.angle === 0) {
        // The box as the pointer wants it, to see which line its moving edge is near.
        const wish = {
          x: handle.x < 0 ? box.x + d.x : box.x, y: handle.y < 0 ? box.y + d.y : box.y,
          w: Math.max(1, box.w + handle.x * d.x), h: Math.max(1, box.h + handle.y * d.y),
        };
        const s = snap(wish, lines, SNAP_PX / scale, edges);
        to.x += s.dx; to.y += s.dy;
        guides = s.guides;
      }
      sizer.to(to, shift);
      useLive.setState({ frame: frameOf(part.el), guides });
    },
    commit: () => edit(sizer.ops(), { label: `Resize ${nameOf(id)}` }),
  };
  return true;
}

export function stepGesture(d: Point, scale: number, keys: Keys): void {
  if (!gesture) return;
  const t = performance.now();
  gesture.step(d, scale, keys);
  stepTimes.push(performance.now() - t);
  if (stepTimes.length > 5000) stepTimes.shift();
}

export function endGesture(keep: boolean): void {
  const g = gesture;
  gesture = null;
  if (g) finish(g.pageId, keep ? g.commit : () => {});
}

export const inGesture = (): boolean => gesture !== null;

/** Arrow keys. Presses that follow each other are one step. */
export function nudgeBy(id: string, dx: number, dy: number): void {
  if (gesture) return;
  if (nudge && nudge.id !== id) endNudge();
  if (!nudge) {
    const { pageId } = useCarousel.getState();
    const part = livePart(id);
    if (!part || !pageId) return;
    useLive.setState({ busy: 'nudge', hover: null });
    nudge = { id, pageId, mover: new Mover(part), d: { x: 0, y: 0 }, timer: setTimeout(endNudge, 600) };
  }
  nudge.d = { x: nudge.d.x + dx, y: nudge.d.y + dy };
  nudge.mover.to(nudge.d.x, nudge.d.y);
  clearTimeout(nudge.timer);
  nudge.timer = setTimeout(endNudge, 600);
  refreshFrame();
}

export function endNudge(): void {
  const n = nudge;
  nudge = null;
  if (!n) return;
  clearTimeout(n.timer);
  finish(n.pageId, () => edit(n.mover.ops(), { label: `Move ${nameOf(n.id)}` }));
}

/** Typed numbers in the "Part" tab. */
export function placeAt(id: string, at: { x?: number; y?: number }): void {
  endNudge();
  const part = livePart(id);
  const { pageId } = useCarousel.getState();
  if (!part || !pageId) return;
  const box = around(frameOf(part.el));
  const mover = new Mover(part);
  mover.to((at.x ?? box.x) - box.x, (at.y ?? box.y) - box.y);
  finish(pageId, () => edit(mover.ops(), { label: `Move ${nameOf(id)}` }));
}

export function sizeTo(id: string, to: { w?: number; h?: number }): void {
  endNudge();
  const [part, node] = [livePart(id), nodeOf(id)];
  const { pageId } = useCarousel.getState();
  if (!part || !node || !pageId) return;
  const can = handlesFor(node, part.el);
  const f = frameOf(part.el);
  const side = to.w !== undefined ? 'x' : 'y';
  const k = to.w !== undefined ? to.w / f.w : to.h! / f.h;
  if (!(k > 0) || !Number.isFinite(k)) return;
  if (can.sides.includes(side)) {
    const sizer = new Sizer(part, side === 'x' ? { x: 1, y: 0 } : { x: 0, y: 1 }, false);
    sizer.to(side === 'x' ? { x: f.w * (k - 1), y: 0 } : { x: 0, y: f.h * (k - 1) });
    finish(pageId, () => edit(sizer.ops(), { label: `Resize ${nameOf(id)}` }));
  } else if (can.corners) {
    const sizer = new Sizer(part, { x: 1, y: 1 }, true);
    sizer.size(f.w * k, f.h * k);
    finish(pageId, () => edit(sizer.ops(), { label: `Resize ${nameOf(id)}` }));
  }
}

/** Everything that is half done goes into the queue: before the tab is hidden or something else begins. */
export function settleGestures(): void {
  endNudge();
  if (gesture) endGesture(true);
}
