import { canMirrorNode, copyNode, cssGradient, decorationNode, isLine, mirrorOps, spotBox, type Spot } from '@vb/ops';
import { CANVAS, type Decoration, type ElementNode, type Filling, type Node, type Operation } from '@vb/schema';
import { around, boxOf, frameOf } from './geometry.ts';
import { adjust } from './gestures.ts';
import { newPartId } from './ids.ts';
import { Mover } from './mover.ts';
import { isElementNode } from './part.ts';
import { isText } from './pick.ts';
import { hits, leaves } from './room.ts';
import { docOf, elementFor, nameOf, redraw } from './slides.ts';
import { design, edit, nodeOf, pageNow, select } from './store.ts';

/** Decorations: put on the page, mirrored, filled. */

/** Behind the words, but in front of a box that covers the whole page. */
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

/** The corner where it covers the least; the first of them when several are free. */
function freeSpot(d: Decoration, pageId: string): Spot {
  const spots: Spot[] = d.w >= CANVAS.w ? [{ x: 0, y: 1 }, { x: 0, y: -1 }] : [{ x: 1, y: -1 }, { x: -1, y: 1 }, { x: -1, y: -1 }, { x: 1, y: 1 }];
  const doc = docOf(pageId);
  if (!doc) return spots[0]!;
  const all = leaves(doc);
  // Those that stand there already count too, also faint ones: two on top of each other are one too many.
  const taken = Array.from(doc.querySelectorAll('[data-vb-page] [data-role="decoration"]')).map(boxOf).filter((b) => b.w * b.h < CANVAS.w * CANVAS.h * 0.55);
  const over = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const covered = (s: Spot) => { const box = spotBox(d, s); return hits(box, all).reduce((sum, l) => sum + over(box, l.box), 0) + taken.reduce((sum, b) => sum + over(box, b), 0); };
  return spots.map((s) => ({ s, c: covered(s) })).reduce((best, x) => (x.c < best.c - 1 ? x : best)).s;
}

/** Puts a decoration into a free corner of the page. */
export function addDecoration(d: Decoration): void {
  const page = pageNow();
  if (!page) return;
  const { afterId, z } = behind(page.id);
  const node = decorationNode(d, newPartId(), spotBox(d, freeSpot(d, page.id)));
  if (z) node.style = { ...node.style, 'z-index': z };
  if (!edit([{ op: 'insert', parentId: page.root.id, afterId, node }], { label: `Add ${d.name.toLowerCase()}` })) return;
  redraw(page.id, true);
  select(node.id);
}

// ── Ready places ─────────────────────────────────────────────────────────────────────────────────────────────────

export function putAt(id: string, s: Spot): void {
  adjust([id], `Place ${nameOf(id)}`, ([part]) => {
    const now = around(frameOf(part!.el));
    const to = spotBox(now, s);
    const m = new Mover(part!);
    m.to(to.x - now.x, to.y - now.y);
    return m.ops();
  });
}

/** A second one on the opposite side, turned by half. */
export function addPair(id: string): void {
  const [node, el, page] = [nodeOf(id), elementFor(id), pageNow()];
  if (!node || !el || !page) return;
  const b = around(frameOf(el));
  const copy = copyNode(node, newPartId()).node;
  if (!edit([{ op: 'insert', parentId: page.root.id, afterId: id, node: { ...copy, angle: (((node.angle ?? 0) + 360) % 360) - 180 || undefined } as Node }], { label: `Pair of ${nameOf(id)}`, key: 'pair', idleMs: 60_000 })) return;
  redraw(page.id, true);
  adjust([copy.id], 'Pair', ([part]) => {
    const now = around(frameOf(part!.el));
    const m = new Mover(part!);
    m.to(CANVAS.w - b.x - b.w - now.x, CANVAS.h - b.y - b.h - now.y);
    return m.ops();
  }, 'pair');
  select(copy.id);
}

// ── Mirrored, filled ─────────────────────────────────────────────────────────────────────────────────────────────

export type { Spot };
export const canMirror = (id: string): boolean => { const n = nodeOf(id); return canMirrorNode(n) && !isLine(n); };
export function mirror(id: string): void {
  const n = nodeOf(id);
  if (canMirrorNode(n)) edit(mirrorOps(n), { label: `Mirror ${nameOf(id)}` });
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
/** A gradient written in the box's own style counts as its filling, so that it can be turned and recoloured like any other. */
const written = (n: ElementNode) => (['background', 'background-image'] as const).filter((k) => n.style?.[k]?.includes('gradient('));
export function fillingOf(id: string): Filling | null {
  const at = fillTarget(id);
  const node = at ? (nodeOf(at) as ElementNode) : null;
  return node ? node.filling ?? (written(node).map((k) => cssGradient(node.style![k])).find((g) => g) ?? null) : null;
}
export function setFilling(id: string, filling: Filling | null, slider = false): void {
  const at = fillTarget(id);
  if (!at) return;
  const node = nodeOf(at) as ElementNode;
  const old = written(node);
  const was = old.length && !filling ? fillingOf(id) : null;
  // It would lie over the new one. Taken away for good, its first colour stays.
  const ops = old.map((k): Operation => ({ op: 'set', id: at, path: `style.${k}`, value: k === 'background' && was?.type === 'gradient' ? was.from : undefined }));
  edit([...ops, { op: 'set', id: at, path: 'filling', value: filling ?? undefined }], { label: 'Change filling', ...(slider ? { key: `filling:${at}` } : {}) });
}
