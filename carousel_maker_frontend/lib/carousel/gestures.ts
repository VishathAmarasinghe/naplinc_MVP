'use client';

import type { Operation } from '@vb/schema';
import { around, frameOf, pointOf, turn, unionOf, type Box, type Frame, type Point } from './geometry';
import { Mover } from './mover';
import type { LivePart } from './part';
import { Sizer, handlesFor, type Handle, type Handles } from './sizer';
import { linesOf, snap, type Lines, type Snapped } from './snap';
import { asFrame, elementFor, livePart, nameAll, neighbours, redraw, refreshFrame } from './slides';
import { goesOver } from './over';
import { closeEdit, discardEdit, edit, isPinned, nodeOf, useCarousel, useLive } from './store';

/** Moving, stretching, turning and nudging what is selected. One gesture is one undo step. */

type Keys = { shift: boolean; free: boolean };
/** `key`: the edit it goes on with, begun before it (a copy that is being dragged). */
type Gesture = { pageId: string; key?: string; step(d: Point, scale: number, keys: Keys): void; ops(): Operation[]; label: string };

let gesture: Gesture | null = null;
let nudge: { ids: string[]; pageId: string; movers: Mover[]; d: Point; timer: ReturnType<typeof setTimeout> } | null = null;

/** Times of the last steps in ms, layout included; the test of plan phase 1 reads them. */
export const stepTimes: number[] = [];
const SNAP_PX = 6;
/** The smallest a selection can be scaled to, and a corner of 90° is easy to hit. */
const SCALE_MIN = 0.05;
const TURN_STEP = 15;
const TURN_SNAP = 2;

const NO_SNAP: Snapped = { dx: 0, dy: 0, guides: [], gaps: [] };
const linesFor = (ids: string[]): Lines => linesOf(neighbours(ids), useCarousel.getState().loaded?.sheet ?? null);
const partsOf = (ids: string[]): LivePart[] => ids.filter((id) => !isPinned(id)).map(livePart).filter((p) => p !== null);
const show = (parts: LivePart[], more: Partial<ReturnType<typeof useLive.getState>> = {}) => {
  const frames = parts.map((p) => frameOf(p.el));
  useLive.setState({ frames, frame: frames.length > 1 ? asFrame(unionOf(frames.map(around))) : frames[0] ?? null, ...more });
};

function finish(pageId: string, commit: () => void): void {
  useLive.setState({ busy: null, guides: [], gaps: [] });
  commit();
  redraw(pageId, true);
  refreshFrame();
}

/** What can be done with everything selected. Several parts only scale, all together. */
export function handlesOf(ids: string[]): Handles | null {
  const all = ids.map((id) => { const [el, node] = [elementFor(id), nodeOf(id)]; return el && node && !isPinned(id) ? handlesFor(node, el) : null; });
  if (!all.length || all.some((h) => !h)) return null;
  return all.length === 1 ? all[0]! : { sides: [], corners: all.every((h) => h!.corners) ? 'ratio' : null, turn: false };
}

export function startMove(ids: string[], key?: string): boolean {
  endNudge();
  const { pageId } = useCarousel.getState();
  const parts = partsOf(ids);
  if (!parts.length || !pageId) return false;
  const box = unionOf(parts.map((p) => around(frameOf(p.el))));
  const lines = linesFor(ids);
  useLive.setState({ busy: 'move', hover: null });
  const movers = parts.map((p) => new Mover(p));
  gesture = {
    pageId, ...(key ? { key } : {}), label: `${key ? 'Copy' : 'Move'} ${nameAll(ids)}`,
    step(d, scale, { shift, free }) {
      let { x, y } = d;
      const only = shift ? (Math.abs(x) > Math.abs(y) ? 'x' : 'y') : null;
      if (only === 'x') y = 0;
      if (only === 'y') x = 0;
      const s = free ? { ...NO_SNAP } : snap({ ...box, x: box.x + x, y: box.y + y }, lines, SNAP_PX / scale);
      if (only === 'x') s.dy = 0;
      if (only === 'y') s.dx = 0;
      for (const m of movers) m.to(x + s.dx, y + s.dy);
      const seen = <T extends { axis: 'x' | 'y' }>(list: T[]) => (only ? list.filter((g) => g.axis === only) : list);
      show(parts, { guides: seen(s.guides), gaps: seen(s.gaps) });
    },
    ops: () => goesOver(parts, movers.flatMap((m) => m.ops())),
  };
  return true;
}

export function startSize(ids: string[], handle: Handle): boolean {
  endNudge();
  const { pageId } = useCarousel.getState();
  if (!pageId || !handlesOf(ids)) return false;
  if (ids.length > 1) return startScale(ids, handle, pageId);
  const id = ids[0]!;
  const [part, node] = [livePart(id), nodeOf(id)];
  if (!part || !node) return false;
  const lines = linesFor(ids);
  const ratioOnly = handlesFor(node, part.el).corners === 'ratio';
  useLive.setState({ busy: 'size', hover: null });
  const sizer = new Sizer(part, handle, ratioOnly);
  const f = sizer.start;
  const box = around(f);
  const edges = { x: handle.x ? [(handle.x + 1) / 2] : [], y: handle.y ? [(handle.y + 1) / 2] : [] };
  gesture = {
    pageId, label: `Resize ${nameAll(ids)}`,
    step(d, scale, { shift, free }) {
      const ratio = handle.x !== 0 && handle.y !== 0 && (ratioOnly || shift);
      const to = { ...d };
      let guides: Snapped['guides'] = [];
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
      show([part], { guides });
    },
    ops: () => goesOver([part], sizer.ops()),
  };
  return true;
}

/** Several parts become larger or smaller together, with the distances between them. The opposite corner stays. */
function scaler(parts: LivePart[], handle: Handle): { box: Box; to(k: number): void; ops(): Operation[] } {
  const box = unionOf(parts.map((p) => around(frameOf(p.el))));
  const fixed = pointOf(asFrame(box), { x: -handle.x, y: -handle.y });
  const sizers = parts.map((p) => new Sizer(p, { x: 1, y: 1 }, true));
  return {
    box,
    to(k) { for (const s of sizers) s.scaleTo(k, { x: fixed.x + (s.start.cx - fixed.x) * k, y: fixed.y + (s.start.cy - fixed.y) * k }); },
    ops: () => sizers.flatMap((s) => s.ops()),
  };
}

function startScale(ids: string[], handle: Handle, pageId: string): boolean {
  const parts = partsOf(ids);
  useLive.setState({ busy: 'size', hover: null });
  const all = scaler(parts, handle);
  const { box } = all;
  gesture = {
    pageId, label: `Resize ${nameAll(ids)}`,
    step(d) {
      const [w, h] = [box.w + handle.x * d.x, box.h + handle.y * d.y];
      all.to(Math.max(SCALE_MIN, (w * box.w + h * box.h) / (box.w ** 2 + box.h ** 2)));
      show(parts);
    },
    ops: () => all.ops(),
  };
  return true;
}

const norm = (deg: number) => { const d = ((deg % 360) + 540) % 360 - 180; return Math.round(d * 10) / 10 + 0; };
/** Turns a part to an angle on the slide, around its middle. */
function turner(part: LivePart): { start: Frame; to(angle: number): void; ops(): Operation[] } {
  const start = frameOf(part.el);
  const mover = new Mover(part);
  const own = part.node.angle ?? 0;
  return {
    start,
    to(angle) {
      part.set('angle', norm(own + angle - start.angle) || undefined).show();
      mover.to(0, 0);
    },
    ops: () => mover.ops(),
  };
}

/** `from`: where the pointer took the handle, in slide pixels. */
export function startTurn(id: string, from: Point): boolean {
  endNudge();
  const { pageId } = useCarousel.getState();
  const part = isPinned(id) ? null : livePart(id);
  if (!part || !pageId) return false;
  useLive.setState({ busy: 'turn', hover: null });
  const t = turner(part);
  const at = (p: Point) => (Math.atan2(p.y - t.start.cy, p.x - t.start.cx) * 180) / Math.PI;
  const zero = at(from);
  gesture = {
    pageId, label: `Turn ${nameAll([id])}`,
    step(d, _scale, { shift, free }) {
      let angle = t.start.angle + at({ x: from.x + d.x, y: from.y + d.y }) - zero;
      if (shift) angle = Math.round(angle / TURN_STEP) * TURN_STEP;
      else {
        angle = Math.round(angle);
        const straight = Math.round(angle / 90) * 90;
        if (!free && Math.abs(angle - straight) <= TURN_SNAP) angle = straight;
      }
      t.to(norm(angle));
      show([part]);
    },
    ops: () => goesOver([part], t.ops()),
  };
  return true;
}

/** For gestures of other kinds (a picture inside its frame). */
export function begin(g: Gesture, busy: NonNullable<ReturnType<typeof useLive.getState>['busy']>): void {
  endNudge();
  useLive.setState({ busy, hover: null });
  gesture = g;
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
  if (!g) return;
  finish(g.pageId, () => {
    if (keep) { const ops = g.ops(); if (ops.length) edit(ops, { label: g.label, ...(g.key ? { key: g.key } : {}) }); }
    if (g.key) { if (keep) closeEdit(g.key); else discardEdit(g.key); }
  });
}

export const inGesture = (): boolean => gesture !== null;

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Arrow keys. Presses that follow each other are one step. */
export function nudgeBy(ids: string[], dx: number, dy: number): void {
  if (gesture) return;
  if (nudge && !sameIds(nudge.ids, ids)) endNudge();
  if (!nudge) {
    const { pageId } = useCarousel.getState();
    const parts = partsOf(ids);
    if (!parts.length || !pageId) return;
    useLive.setState({ busy: 'nudge', hover: null });
    nudge = { ids, pageId, movers: parts.map((p) => new Mover(p)), d: { x: 0, y: 0 }, timer: setTimeout(endNudge, 600) };
  }
  nudge.d = { x: nudge.d.x + dx, y: nudge.d.y + dy };
  for (const m of nudge.movers) m.to(nudge.d.x, nudge.d.y);
  clearTimeout(nudge.timer);
  nudge.timer = setTimeout(endNudge, 600);
  refreshFrame();
}

export function endNudge(): void {
  const n = nudge;
  nudge = null;
  if (!n) return;
  clearTimeout(n.timer);
  finish(n.pageId, () => edit(goesOver(n.movers.map((m) => m.part), n.movers.flatMap((m) => m.ops())), { label: `Move ${nameAll(n.ids)}` }));
}

/** One change of place or size without a pointer: typed numbers, aligning, copies. `key`: joins the edit begun with it. */
export function adjust(ids: string[], label: string, change: (parts: LivePart[]) => Operation[], key?: string): void {
  endNudge();
  const { pageId } = useCarousel.getState();
  const parts = partsOf(ids);
  if (!parts.length || !pageId) return;
  const ops = change(parts);
  finish(pageId, () => { if (ops.length) edit(ops, { label, ...(key ? { key } : {}) }); });
}

/** Typed numbers in the "Part" tab. */
export function placeAt(ids: string[], at: { x?: number; y?: number }): void {
  adjust(ids, `Move ${nameAll(ids)}`, (parts) => {
    const box = unionOf(parts.map((p) => around(frameOf(p.el))));
    return parts.flatMap((p) => { const m = new Mover(p); m.to((at.x ?? box.x) - box.x, (at.y ?? box.y) - box.y); return m.ops(); });
  });
}

export function turnTo(id: string, angle: number): void {
  adjust([id], `Turn ${nameAll([id])}`, ([part]) => { const t = turner(part!); t.to(angle); return t.ops(); });
}

export function sizeTo(ids: string[], to: { w?: number; h?: number }): void {
  const can = handlesOf(ids);
  if (!can) return;
  adjust(ids, `Resize ${nameAll(ids)}`, (parts) => {
    const part = parts[0]!;
    const f = parts.length > 1 ? asFrame(unionOf(parts.map((p) => around(frameOf(p.el))))) : frameOf(part.el);
    const side = to.w !== undefined ? 'x' : 'y';
    const k = to.w !== undefined ? to.w / f.w : to.h! / f.h;
    if (!(k > 0) || !Number.isFinite(k)) return [];
    if (parts.length > 1) { const s = scaler(parts, { x: 1, y: 1 }); s.to(Math.max(SCALE_MIN, k)); return s.ops(); }
    if (can.sides.includes(side)) {
      const sizer = new Sizer(part, side === 'x' ? { x: 1, y: 0 } : { x: 0, y: 1 }, false);
      sizer.to(turn(side === 'x' ? { x: f.w * (k - 1), y: 0 } : { x: 0, y: f.h * (k - 1) }, f.angle));
      return sizer.ops();
    }
    if (!can.corners) return [];
    const sizer = new Sizer(part, { x: 1, y: 1 }, true);
    sizer.size(f.w * k, f.h * k);
    return sizer.ops();
  });
}

/** Everything that is half done goes into the queue: before the tab is hidden or something else begins. */
export function settleGestures(): void {
  endNudge();
  if (gesture) endGesture(true);
}
