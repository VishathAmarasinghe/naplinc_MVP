import { lineOps } from '@vb/ops';
import type { Design, ElementNode, LineLook, Operation } from '@vb/schema';
import { dashesOf, lineStyleOf, type LineStyle } from '@vb/schema';
import { walkNodes } from '@vb/schema';
import { hex, setField, setLook } from './look.ts';
import { isElementNode } from './part.ts';
import { elementFor, nameOf } from './slides.ts';
import { design, edit, nodeOf, tokensNow } from './store.ts';

/** Boxes and drawings: their fill, border, corners, spacing and the colours in them. */

export type BoxLook = { fill: string | null; gradient: boolean; border: number; borderColor: string; radius: number; radiusMax: number; padding: number };
const SIDES = ['top', 'right', 'bottom', 'left'];
const clear = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, undefined]));

export function boxLook(id: string): BoxLook | null {
  const [el, node] = [elementFor(id) as HTMLElement | null, nodeOf(id)];
  if (!el || !node || !isElementNode(node)) return null;
  const cs = el.ownerDocument.defaultView!.getComputedStyle(el);
  const clearFill = /^(transparent|rgba\(.*, 0\))$/.test(cs.backgroundColor);
  const half = Math.min(el.offsetWidth, el.offsetHeight) / 2;
  const r = cs.borderTopLeftRadius;
  return {
    fill: clearFill ? null : hex(cs.backgroundColor), gradient: cs.backgroundImage !== 'none',
    border: parseFloat(cs.borderTopWidth) || 0, borderColor: hex(cs.borderTopColor),
    radius: Math.min(half, r.endsWith('%') ? (parseFloat(r) / 50) * half : parseFloat(r) || 0), radiusMax: Math.round(half),
    padding: parseFloat(cs.paddingTop) || 0,
  };
}

export const setFill = (id: string, color: string | undefined): void => setLook(id, { ...clear(['background-image', 'background-color']), background: color }, 'Change fill');
export function setBorder(id: string, width: number, color: string, slider = false): void {
  setLook(id, { ...clear(['border-width', 'border-color', 'border-style', ...SIDES.map((s) => `border-${s}`)]), border: width > 0 ? `${width}px solid ${color}` : undefined }, 'Change border', slider ? 'border' : undefined);
}
export const setRadius = (id: string, px: number): void => setLook(id, { 'border-radius': px > 0 ? `${px}px` : undefined }, 'Change corners', 'radius');
export const setPadding = (id: string, px: number): void => setLook(id, { ...clear(SIDES.map((s) => `padding-${s}`)), padding: `${px}px` }, 'Change spacing', 'padding');

// ── Drawings ─────────────────────────────────────────────────────────────────────────────────────────────────────

type Place = { id: string; path: string };
/** Every colour in a drawing, with all places that have it. */
export type DrawnColor = { color: string; places: Place[] };
const PAINT = ['fill', 'stroke', 'stop-color', 'color'];

const shown = (value: string, tokens: Design['tokens']): string | null => {
  const token = /^(?:\$|var\(--)([a-z][\w-]*)\)?$/i.exec(value.trim());
  const v = token ? tokens[token[1]!] : value.trim();
  return v && /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : null;
};

export function drawnColors(id: string): DrawnColor[] {
  const [d, node] = [design(), nodeOf(id)];
  if (!d || !node) return [];
  const out = new Map<string, Place[]>();
  const tokens = tokensNow(id);
  for (const n of walkNodes(node)) {
    if (!isElementNode(n)) continue;
    for (const [group, values] of [['style', n.style], ['attrs', n.attrs]] as const) {
      for (const k of PAINT) {
        const color = values?.[k] && shown(values[k], tokens);
        if (color) out.set(color, [...(out.get(color) ?? []), { id: n.id, path: `${group}.${k}` }]);
      }
    }
  }
  return [...out].map(([color, places]) => ({ color, places }));
}

export function setDrawnColor(id: string, places: Place[], value: string): void {
  edit(places.map((p): Operation => ({ op: 'set', id: p.id, path: p.path, value })), { label: `Change colour of ${nameOf(id)}` });
}

/** The thickness of the lines of a drawing, when they all have the same. */
export function strokeOf(id: string): { width: number; places: Place[] } | null {
  const node = nodeOf(id);
  if (!node) return null;
  const all = [...walkNodes(node)].filter(isElementNode).flatMap((n: ElementNode) => ([['style', n.style], ['attrs', n.attrs]] as const).flatMap(([group, v]) => (v?.['stroke-width'] ? [{ id: n.id, path: `${group}.stroke-width`, width: parseFloat(v['stroke-width']) }] : [])));
  return all.length && all.every((x) => x.width === all[0]!.width) ? { width: all[0]!.width, places: all } : null;
}
export function setStroke(id: string, places: Place[], width: number): void {
  const node = nodeOf(id);
  const line = node ? lineOps(node, { width }) : [];
  if (line.length) { edit(line, { label: 'Change line', key: `stroke:${id}` }); return; }
  const dashes = lineStyleNow(id);
  if (dashes && dashes.style !== 'solid') { edit([...places.map((p): Operation => ({ op: 'set', id: p.id, path: p.path, value: p.path.startsWith('style') ? `${width}px` : String(width) })), ...dashes.ids.map((x): Operation => ({ op: 'set', id: x, path: 'attrs.stroke-dasharray', value: dashesOf(dashes.style, width) }))], { label: 'Change line', key: `stroke:${id}` }); return; }
  edit(places.map((p): Operation => ({ op: 'set', id: p.id, path: p.path, value: p.path.startsWith('style') ? `${width}px` : String(width) })), { label: 'Change line', key: `stroke:${id}` });
}

export const setIconColor = (id: string, color: string): void => setField(id, 'color', color, 'Change colour');

/** Solid, dashed or dotted, for a drawing made of lines alone; null for others. */
export function lineStyleNow(id: string): { style: LineStyle; ids: string[] } | null {
  const node = nodeOf(id);
  if (!node || !isElementNode(node) || node.tag !== 'svg') return null;
  const all = [...walkNodes(node)].filter(isElementNode).filter((n) => n.id !== id && n.tag !== 'svg' && n.tag !== 'g');
  if (!all.length || all.some((n) => (n.attrs?.fill ?? n.style?.fill) !== 'none' || !n.attrs?.['stroke-width'])) return null;
  return { style: lineStyleOf(all[0]!.attrs?.['stroke-dasharray']), ids: all.map((n) => n.id) };
}
export function setLineStyle(id: string, style: LineStyle): void {
  const [now, stroke] = [lineStyleNow(id), strokeOf(id)];
  if (now && stroke) edit(now.ids.flatMap((x): Operation[] => [{ op: 'set', id: x, path: 'attrs.stroke-dasharray', value: dashesOf(style, stroke.width) }, { op: 'set', id: x, path: 'attrs.stroke-linecap', value: 'round' }]), { label: 'Change line style' });
}
export function setLine(id: string, change: Partial<LineLook>): void {
  const node = nodeOf(id);
  const ops = node ? lineOps(node, change) : [];
  if (ops.length) edit(ops, { label: 'Change line' });
}
