import { CANVAS } from '@vb/schema';
import type { SheetLines } from './api';
import type { Box } from './geometry';

/** Helping lines while moving and stretching: the margin, the middle of the slide, and edges and middles of other parts. */

export type Guide = { axis: 'x' | 'y'; at: number; from: number; to: number; kind: 'margin' | 'middle' | 'part' };
type Line = { at: number; from: number; to: number; kind: Guide['kind'] };
export type Lines = { x: Line[]; y: Line[]; margin: number };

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
  return { x, y, margin };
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

/** `edges`: which parts of the box may snap; all three while moving, the moving edge while stretching. */
export function snap(box: Box, lines: Lines, reach: number, edges: { x: number[]; y: number[] } = { x: [0, 0.5, 1], y: [0, 0.5, 1] }): { dx: number; dy: number; guides: Guide[] } {
  const xs = edges.x.map((k) => box.x + box.w * k);
  const ys = edges.y.map((k) => box.y + box.h * k);
  const dx = best(xs, lines.x, reach) ?? 0;
  const dy = best(ys, lines.y, reach) ?? 0;
  return {
    dx, dy,
    guides: [
      ...touched('x', xs.map((v) => v + dx), [box.y + dy, box.y + dy + box.h], lines.x),
      ...touched('y', ys.map((v) => v + dy), [box.x + dx, box.x + dx + box.w], lines.y),
    ],
  };
}
