import { canMirrorNode, copyNode, decorationNode, mirrorOps, spotBox, type Spot } from '@vb/ops';
import { CANVAS, type Decoration, type ElementNode, type Filling, type Node, type Operation } from '@vb/schema';
import { around, boxOf, frameOf } from './geometry.ts';
import { adjust } from './gestures.ts';
import { newPartId } from './ids.ts';
import { Mover } from './mover.ts';
import { isElementNode } from './part.ts';
import { isText } from './pick.ts';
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

/** Puts a decoration into a corner of the page. */
export function addDecoration(d: Decoration): void {
  const page = pageNow();
  if (!page) return;
  const { afterId, z } = behind(page.id);
  const node = decorationNode(d, newPartId(), spotBox(d, d.w >= CANVAS.w ? { x: 0, y: 1 } : { x: 1, y: -1 }));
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
export const canMirror = (id: string): boolean => canMirrorNode(nodeOf(id));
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
export const fillingOf = (id: string): Filling | null => { const at = fillTarget(id); return (at && (nodeOf(at) as ElementNode).filling) || null; };
export function setFilling(id: string, filling: Filling | null, slider = false): void {
  const at = fillTarget(id);
  if (!at) return;
  edit([{ op: 'set', id: at, path: 'filling', value: filling ?? undefined }], { label: 'Change filling', ...(slider ? { key: `filling:${at}` } : {}) });
}
