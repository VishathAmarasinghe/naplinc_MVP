import { CANVAS } from '@vb/schema';
import type { SheetLines } from './api.ts';
import type { Box } from './geometry.ts';

/** Helping lines while moving and stretching: the margin, the middle of the page, edges and middles of other parts, and equal distances. */

export type Guide = { axis: 'x' | 'y'; at: number; from: number; to: number; kind: 'margin' | 'middle' | 'part' };
/** A distance between two parts, along `axis`; all shown at once are equal. */
export type Gap = { axis: 'x' | 'y'; at: number; from: number; to: number };
type Line = { at: number; from: number; to: number; kind: Guide['kind'] };
export type Lines = { x: Line[]; y: Line[]; margin: number; boxes: Box[] };
export type Snapped = { dx: number; dy: number; guides: Guide[]; gaps: Gap[] };

export const DEFAULT_MARGIN = 64;

export function linesOf(others: Box[], sheet: SheetLines | null): Lines {
  const margin = sheet?.margin ?? DEFAULT_MARGIN;
  const across = { from: 0, to: CANVAS.h };
  const along = { from: 0, to: CANVAS.w };
  const x: Line[] = [
    { at: CANVAS.w / 2, ...across, kind: 'middle' }, { at: margin, ...across, kind: 'margin' }, { at: CANVAS.w - margin, ...across, kind: 'margin' },
  ];
  const y: Line[] = [
    { at: CANVAS.h / 2, ...along, kind: 'middle' }, { at: margin, ...along, kind: 'margin' }, { at: CANVAS.h - margin, ...along, kind: 'margin' },
    ...(sheet ? [{ at: sheet.titleTop, ...along, kind: 'margin' as const }] : []),
  ];
  for (const b of others) {
    for (const at of [b.x, b.x + b.w / 2, b.x + b.w]) x.push({ at, from: b.y, to: b.y + b.h, kind: 'part' });
    for (const at of [b.y, b.y + b.h / 2, b.y + b.h]) y.push({ at, from: b.x, to: b.x + b.w, kind: 'part' });
  }
  return { x, y, margin, boxes: others };
}

function best(points: number[], lines: Line[], reach: number): number | null {
  let d: number | null = null;
  for (const l of lines) for (const p of points) if (Math.abs(l.at - p) <= reach && (d === null || Math.abs(l.at - p) < Math.abs(d) - 1e-6)) d = l.at - p;
  return d;
}

/** Lines the box now stands on, one per place, drawn from the box to the part they belong to. */
function touched(axis: 'x' | 'y', points: number[], span: [number, number], lines: Line[]): Guide[] {
  const out = new Map<string, Guide>();
  for (const l of lines) {
    if (!points.some((p) => Math.abs(p - l.at) < 0.3)) continue;
    const key = `${l.kind === 'part' ? 'part' : 'page'}${Math.round(l.at * 2)}`;
    const old = out.get(key);
    const g: Guide = l.kind === 'part' ? { axis, at: l.at, from: Math.min(l.from, span[0]), to: Math.max(l.to, span[1]), kind: 'part' } : { axis, ...l };
    out.set(key, old ? { ...old, from: Math.min(old.from, g.from), to: Math.max(old.to, g.to) } : g);
  }
  return [...out.values()];
}

// ── Equal distances ──────────────────────────────────────────────────────────────────────────────────────────────

/** A box seen along one axis: where it starts and ends on it, and across it. */
type Span = { a: number; b: number; c: number; d: number };
const along = (axis: 'x' | 'y') => (b: Box): Span => (axis === 'x' ? { a: b.x, b: b.x + b.w, c: b.y, d: b.y + b.h } : { a: b.y, b: b.y + b.h, c: b.x, d: b.x + b.w });
const facing = (p: Span, q: Span) => Math.min(p.d, q.d) - Math.max(p.c, q.c) > 0;
/** Distances under this look like parts that touch. */
const GAP_MIN = 4;

/** Where the box would have the same distance to its neighbours as they have to each other, or stand in the middle of two. */
function gapPlaces(box: Span, others: Span[]): { at: number; pairs: [Span | null, Span | null][] }[] {
  const row = others.filter((o) => facing(o, box)).sort((p, q) => p.a - q.a);
  const size = box.b - box.a;
  const out: { at: number; pairs: [Span | null, Span | null][] }[] = [];
  row.forEach((p, i) => {
    const q = row.slice(i + 1).find((o) => o.a >= p.b);
    if (!q) return;
    const gap = q.a - p.b;
    if (gap < GAP_MIN) return;
    if (gap > size + 2 * GAP_MIN) out.push({ at: p.b + (gap - size) / 2, pairs: [[p, null], [null, q]] });
    out.push({ at: q.b + gap, pairs: [[p, q], [q, null]] }, { at: p.a - gap - size, pairs: [[null, p], [p, q]] });
  });
  return out;
}

function gapsAt(axis: 'x' | 'y', box: Box, others: Box[], reach: number): { d: number; gaps: (moved: Box) => Gap[] } | null {
  const of = along(axis);
  const me = of(box);
  let hit: { d: number; pairs: [Span | null, Span | null][] } | null = null;
  for (const p of gapPlaces(me, others.map(of))) {
    const d = p.at - me.a;
    if (Math.abs(d) <= reach && (!hit || Math.abs(d) < Math.abs(hit.d) - 1e-6)) hit = { d, pairs: p.pairs };
  }
  if (!hit) return null;
  const { d, pairs } = hit;
  return {
    d,
    gaps: (moved) => pairs.map(([p, q]) => {
      const [l, r] = [p ?? of(moved), q ?? of(moved)];
      return { axis, at: (Math.max(l.c, r.c) + Math.min(l.d, r.d)) / 2, from: l.b, to: r.a };
    }),
  };
}

/** `edges`: which parts of the box may snap; all three while moving, the moving edge while stretching. */
export function snap(box: Box, lines: Lines, reach: number, edges: { x: number[]; y: number[] } | null = null): Snapped {
  const all = edges ?? { x: [0, 0.5, 1], y: [0, 0.5, 1] };
  const xs = all.x.map((k) => box.x + box.w * k);
  const ys = all.y.map((k) => box.y + box.h * k);
  const [lx, ly] = [best(xs, lines.x, reach), best(ys, lines.y, reach)];
  // Only a moving part takes equal distances, and only where no line is nearer.
  const [gx, gy] = edges ? [null, null] : [gapsAt('x', box, lines.boxes, reach), gapsAt('y', box, lines.boxes, reach)];
  const pickOne = (line: number | null, gap: { d: number } | null) => (gap && (line === null || Math.abs(gap.d) < Math.abs(line) - 1e-6) ? gap.d : line ?? 0);
  const [dx, dy] = [pickOne(lx, gx), pickOne(ly, gy)];
  const moved = { ...box, x: box.x + dx, y: box.y + dy };
  return {
    dx, dy,
    guides: [
      ...touched('x', xs.map((v) => v + dx), [moved.y, moved.y + moved.h], lines.x),
      ...touched('y', ys.map((v) => v + dy), [moved.x, moved.x + moved.w], lines.y),
    ],
    gaps: [...(gx && Math.abs(gx.d - dx) < 0.3 ? gx.gaps(moved) : []), ...(gy && Math.abs(gy.d - dy) < 0.3 ? gy.gaps(moved) : [])],
  };
}
