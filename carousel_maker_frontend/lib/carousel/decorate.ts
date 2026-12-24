'use client';

import { copyNode } from '@vb/ops';
import { CANVAS, type Decoration, type ElementNode, type Filling, type Node, type Operation } from '@vb/schema';
import { around, boxOf, frameOf, type Box } from './geometry';
import { adjust } from './gestures';
import { newPartId } from './ids';
import { copiesOf } from './links';
import { Mover } from './mover';
import { isElementNode, kindOf } from './part';
import { isText } from './pick';
import { askReading } from './reading';
import { docOf, elementFor, nameOf, redraw } from './slides';
import { design, edit, homeOf, isPinned, nodeOf, pageNow, select, useCarousel } from './store';
import { useUi } from './ui';

/** Decorations, and what every part directly on the slide can do: stand on several slides, and go on over the edge. */

/** One path, so that it takes one colour, gradient or pattern. */
function drawing(d: Decoration, id: string, box: Box): ElementNode {
  return {
    id, tag: 'svg', name: d.name, role: 'decoration', attrs: { viewBox: `0 0 ${d.w} ${d.h}` },
    style: { position: 'absolute', left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px`, overflow: 'visible' },
    children: [{ id: `${id}n1`, tag: 'path', attrs: { d: d.d, ...(d.line ? { fill: 'none', stroke: '$accent', 'stroke-width': String(d.line), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } : { fill: '$accent' }) } }],
  };
}

/** Behind the words, but in front of a box that covers the whole slide. */
function behind(pageId: string): { afterId: string | null; z?: string } {
  const doc = docOf(pageId);
  const page = design()?.pages.find((p) => p.id === pageId);
  let out: { afterId: string | null; z?: string } = { afterId: null };
  if (!doc || !page) return out;
  for (const n of page.root.children ?? []) {
    const el = doc.querySelector(`[data-vb-id="${CSS.escape(n.id)}"]`);
    if (!el) continue;
    const b = boxOf(el);
    if (isText(el) || el.textContent?.trim() || b.w * b.h < CANVAS.w * CANVAS.h * 0.85) break;
    const z = el.ownerDocument.defaultView!.getComputedStyle(el).zIndex;
    out = { afterId: n.id, ...(Number(z) > 0 ? { z } : {}) };
  }
  return out;
}

/** Puts a decoration into a corner of the open slide, or of every slide as one linked part. */
export function addDecoration(d: Decoration): void {
  const now = design();
  const { pageId } = useCarousel.getState();
  if (!now || !pageId) return;
  const everywhere = useUi.getState().scope === 'all';
  const box = spotBox(d, d.w >= CANVAS.w ? { x: 0, y: 1 } : { x: 1, y: -1 });
  const link = everywhere ? newPartId() : undefined;
  let mine = '';
  const ops = now.pages.filter((p) => everywhere || p.id === pageId).map((p): Operation => {
    const { afterId, z } = behind(p.id);
    const node = drawing(d, newPartId(), box);
    if (z) node.style = { ...node.style, 'z-index': z };
    if (link) node.link = link;
    if (p.id === pageId) mine = node.id;
    return { op: 'insert', parentId: p.root.id, afterId, node };
  });
  if (!edit(ops, { label: `Add ${d.name.toLowerCase()}`, raw: true })) return;
  redraw(pageId, true);
  select(mine);
  // Whoever adds one part often adds another.
  useUi.setState({ tab: { tab: 'design', for: mine } });
  askReading();
}

// ── Ready places ─────────────────────────────────────────────────────────────────────────────────────────────────

/** -1, 0, 1 for left, middle, right and top, middle, bottom. `next`: half on this slide and half on the next one. */
export type Spot = { x: -1 | 0 | 1; y: -1 | 0 | 1; next?: boolean };
/** So much of a part in a corner lies outside. */
const OUTSIDE = 0.3;
function spotBox({ w, h }: { w: number; h: number }, s: Spot): Box {
  const along = (at: number, size: number, all: number) => Math.round(at === 0 ? (all - size) / 2 : at < 0 ? -size * OUTSIDE : all - size * (1 - OUTSIDE));
  // As wide as the slide: it lies at the edge, not over it.
  const wide = w >= CANVAS.w;
  return { x: s.next ? Math.round(CANVAS.w - w / 2) : wide ? (CANVAS.w - w) / 2 : along(s.x, w, CANVAS.w), y: wide && s.y ? (s.y < 0 ? 0 : CANVAS.h - h) : along(s.y, h, CANVAS.h), w, h };
}
export function putAt(id: string, s: Spot): void {
  adjust([id], `Place ${nameOf(id)}`, ([part]) => {
    const now = around(frameOf(part!.el));
    const to = spotBox(now, s);
    const m = new Mover(part!);
    m.to(to.x - now.x, to.y - now.y);
    return [...m.ops(), ...(s.next && onSlide(id) ? [{ op: 'set' as const, id, path: 'over', value: true }] : [])];
  });
  askReading();
}

/** A second one on the opposite side, turned by half. */
export function addPair(id: string): void {
  const [node, el, page] = [nodeOf(id), elementFor(id), pageNow()];
  if (!node || !el || !page) return;
  const b = around(frameOf(el));
  const copy = copyNode(node, newPartId()).node;
  if (!edit([{ op: 'insert', parentId: page.root.id, afterId: id, node: { ...copy, angle: (((node.angle ?? 0) + 360) % 360) - 180 || undefined } as Node }], { label: `Pair of ${nameOf(id)}`, key: 'pair', idleMs: 60_000, raw: true })) return;
  redraw(page.id, true);
  adjust([copy.id], 'Pair', ([part]) => {
    const now = around(frameOf(part!.el));
    const m = new Mover(part!);
    m.to(CANVAS.w - b.x - b.w - now.x, CANVAS.h - b.y - b.h - now.y);
    return m.ops();
  }, 'pair');
  select(copy.id);
}

// ── On several slides ────────────────────────────────────────────────────────────────────────────────────────────

/** Directly on its slide, not inside another part: only such parts can be linked and go over the edge. */
export const onSlide = (id: string): boolean => { const home = homeOf(id); return !!home?.root.children?.some((c) => c.id === id); };
/** It has a place of its own; what stands in a row or stack would stand elsewhere on another slide. */
const isPlaced = (id: string): boolean => { const el = elementFor(id); return !!el && el.ownerDocument.defaultView!.getComputedStyle(el).position === 'absolute'; };
export const slidesOf = (id: string): string[] => { const [d, n] = [design(), nodeOf(id)]; const home = homeOf(id); return d && n?.link ? copiesOf(d, n.link).map((c) => c.pageId) : home ? [home.id] : []; };

/** Puts the part on exactly these slides, all of them linked. The open one keeps it. */
export function linkTo(id: string, pageIds: string[]): void {
  const [d, node, home] = [design(), nodeOf(id), homeOf(id)];
  if (!d || !node || !home || !onSlide(id)) return;
  const have = copiesOf(d, node.link);
  const want = d.pages.filter((p) => p.id === home.id || pageIds.includes(p.id));
  const link = want.length > 1 ? node.link ?? newPartId() : undefined;
  const at = home.root.children!.findIndex((c) => c.id === id);
  const under = home.root.children!.slice(at + 1).some((c) => isElementNode(c));
  const ops: Operation[] = [
    ...(node.link !== link ? [{ op: 'set' as const, id, path: 'link', value: link }] : []),
    ...have.filter((h) => h.node.id !== id && !want.some((p) => p.id === h.pageId)).map((h): Operation => ({ op: 'delete', id: h.node.id })),
    ...want.filter((p) => p.id !== home.id && !have.some((h) => h.pageId === p.id)).map((p): Operation => {
      const copy = copyNode(node, newPartId());
      // As on its own slide: over everything, or behind the words.
      return { op: 'insert', parentId: p.root.id, ...(under ? { afterId: behind(p.id).afterId } : {}), node: { ...copy.node, link, ...(copy.node.position ? { position: { ...copy.node.position, home: { parentId: p.root.id, afterId: null } } } : {}) } as Node };
    }),
  ];
  if (edit(ops, { label: want.length > 1 ? `${nameOf(id)} on ${want.length} slides` : `${nameOf(id)} only here`, raw: true })) askReading();
}

export function setOver(id: string, on: boolean): void {
  edit([{ op: 'set', id, path: 'over', value: on }], { label: on ? 'Go on to the next slide' : 'End at the edge' });
  const { pageId } = useCarousel.getState();
  if (pageId) redraw(pageId, true);
}

// ── Mirrored, filled ─────────────────────────────────────────────────────────────────────────────────────────────

const widthOf = (n: ElementNode) => Number(n.attrs?.viewBox?.trim().split(/[\s,]+/)[2]) || 0;
const flipOf = (n: ElementNode) => `translate(${widthOf(n)} 0) scale(-1 1)`;
export const canMirror = (id: string): boolean => { const n = nodeOf(id); return !!n && isElementNode(n) && n.tag === 'svg' && widthOf(n) > 0; };
export function mirror(id: string): void {
  const n = nodeOf(id) as ElementNode;
  const flip = flipOf(n);
  edit((n.children ?? []).filter((c) => isElementNode(c) && c.tag !== 'defs').map((c): Operation => {
    const now = (c as ElementNode).attrs?.transform ?? '';
    const next = now.startsWith(flip) ? now.slice(flip.length).trim() : `${flip} ${now}`.trim();
    return { op: 'set', id: c.id, path: 'attrs.transform', value: next || undefined };
  }), { label: `Mirror ${nameOf(id)}` });
}

const SHAPES = ['rect', 'circle', 'ellipse', 'path', 'polygon', 'polyline'];
/** What a gradient or pattern goes on: a box, a shape in a drawing, or the only filled shape of a drawing. */
export function fillTarget(id: string): string | null {
  const node = nodeOf(id);
  if (!node || !isElementNode(node)) return null;
  const painted = (n: Node) => isElementNode(n) && SHAPES.includes(n.tag) && (n.style?.fill ?? n.attrs?.fill) !== 'none';
  if (node.tag === 'svg') { const all = (node.children ?? []).filter((c) => !isElementNode(c) || c.tag !== 'defs'); return all.length === 1 && painted(all[0]!) ? all[0]!.id : null; }
  if (SHAPES.includes(node.tag)) return painted(node) ? id : null;
  return elementFor(id)?.namespaceURI?.endsWith('svg') ? null : id;
}
export const fillingOf = (id: string): Filling | null => { const at = fillTarget(id); return (at && (nodeOf(at) as ElementNode).filling) || null; };
export function setFilling(id: string, filling: Filling | null, slider = false): void {
  const at = fillTarget(id);
  if (!at) return;
  edit([{ op: 'set', id: at, path: 'filling', value: filling ?? undefined }], { label: 'Change filling', ...(slider ? { key: `filling:${at}` } : {}) });
  askReading();
}

export const canGoOver = (id: string): boolean => onSlide(id) && isPlaced(id) && !isPinned(id) && kindOf(nodeOf(id)!) !== 'spacer';
