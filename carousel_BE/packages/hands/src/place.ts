import type { Operation } from '@vb/schema';
import { around, frameOf, pointOf, turn, unionOf, type Box, type Frame } from './geometry.ts';
import { Mover } from './mover.ts';
import type { LivePart } from './part.ts';
import { handlesFor, Sizer, type Handle, type Handles } from './sizer.ts';
import { edit, elementFor, isPinned, livePart, nameAll, nodeOf, redraw, stage } from './stage.ts';

/** Place, size and angle of parts, given as numbers. What the pointer does with them is in the editor. */

/** The smallest a selection can be scaled to. */
export const SCALE_MIN = 0.05;
export const asFrame = (b: Box): Frame => ({ cx: b.x + b.w / 2, cy: b.y + b.h / 2, w: b.w, h: b.h, angle: 0 });
export const partsOf = (ids: string[]): LivePart[] => ids.filter((id) => !isPinned(id)).map(livePart).filter((p) => p !== null);

/** What can be done with everything selected. Several parts only scale, all together. */
export function handlesOf(ids: string[]): Handles | null {
  const all = ids.map((id) => { const [el, node] = [elementFor(id), nodeOf(id)]; return el && node && !isPinned(id) ? handlesFor(node, el) : null; });
  if (!all.length || all.some((h) => !h)) return null;
  return all.length === 1 ? all[0]! : { sides: [], corners: all.every((h) => h!.corners) ? 'ratio' : null, turn: false };
}

/** Several parts become larger or smaller together, with the distances between them. The opposite corner stays. */
export function scaler(parts: LivePart[], handle: Handle): { box: Box; to(k: number): void; ops(): Operation[] } {
  const box = unionOf(parts.map((p) => around(frameOf(p.el))));
  const fixed = pointOf(asFrame(box), { x: -handle.x, y: -handle.y });
  const sizers = parts.map((p) => new Sizer(p, { x: 1, y: 1 }, true));
  return {
    box,
    to(k) { for (const s of sizers) s.scaleTo(k, { x: fixed.x + (s.start.cx - fixed.x) * k, y: fixed.y + (s.start.cy - fixed.y) * k }); },
    ops: () => sizers.flatMap((s) => s.ops()),
  };
}

export const norm = (deg: number) => { const d = ((deg % 360) + 540) % 360 - 180; return Math.round(d * 10) / 10 + 0; };
/** Turns a part to an angle on the slide, around its middle. */
export function turner(part: LivePart): { start: Frame; to(angle: number): void; ops(): Operation[] } {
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

/** One change of place or size without a pointer: typed numbers, aligning, copies. `key`: joins the edit begun with it. */
export function adjust(ids: string[], label: string, change: (parts: LivePart[]) => Operation[], key?: string): void {
  stage().still();
  const pageId = stage().pageId();
  const parts = partsOf(ids);
  if (!parts.length || !pageId) return;
  const ops = change(parts);
  stage().release();
  if (ops.length) edit(ops, { label, ...(key ? { key } : {}) });
  redraw(pageId, true);
}

/** The upper left corner of the part, or of the box around all of them, to a point of the slide. */
export function placeAt(ids: string[], at: { x?: number; y?: number }): void {
  adjust(ids, `Move ${nameAll(ids)}`, (parts) => {
    const box = unionOf(parts.map((p) => around(frameOf(p.el))));
    return parts.flatMap((p) => { const m = new Mover(p); m.to((at.x ?? box.x) - box.x, (at.y ?? box.y) - box.y); return m.ops(); });
  });
}

export function turnTo(id: string, angle: number): void {
  adjust([id], `Turn ${nameAll([id])}`, ([part]) => { const t = turner(part!); t.to(angle); return t.ops(); });
}

/** Larger or smaller as a whole, letters too; the middle stays. */
export function scaleBy(ids: string[], k: number): void {
  if (!handlesOf(ids)?.corners || !(k > 0)) return;
  adjust(ids, `Resize ${nameAll(ids)}`, (parts) => {
    if (parts.length === 1) { const s = new Sizer(parts[0]!, { x: 1, y: 1 }, true); s.scaleTo(k, { x: s.start.cx, y: s.start.cy }); return s.ops(); }
    const box = asFrame(unionOf(parts.map((p) => around(frameOf(p.el)))));
    return parts.flatMap((p) => { const s = new Sizer(p, { x: 1, y: 1 }, true); s.scaleTo(k, { x: box.cx + (s.start.cx - box.cx) * k, y: box.cy + (s.start.cy - box.cy) * k }); return s.ops(); });
  });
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
