'use client';

import { copyNode } from '@vb/ops';
import type { Claim, ElementNode, Node, Operation } from '@vb/schema';
import { around, boxOf, frameOf, isDrawn, outerSvg, unionOf, type Point } from './geometry';
import { adjust, startMove } from './gestures';
import { newGroupId, newKey, newPartId } from './ids';
import { said } from './look';
import { Mover } from './mover';
import { isElementNode, kindOf, omit, round } from './part';
import { idOf, isText } from './pick';
import { elementFor, nameAll, redraw } from './slides';
import { chainNow, choose, closeEdit, design, edit, nodeOf, pageNow, useCarousel } from './store';

/**
 * Copying parts, on the same slide or to another one. A copy stands freely on the slide: what its part took over from the
 * boxes around it (its place, its width, the font) is written into it, so it looks the same wherever it goes.
 */

/** One part, ready to be put on any slide. `at`: its middle on the slide it came from. */
type Copy = { node: Node; claims: Claim[]; at: Point; group?: string };
export type Clip = { projectId: string; pageId: string; parts: Copy[] };

/** What words and boxes take over from around them. */
const INHERITED = ['font-family', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align', 'text-transform', 'color', 'white-space'];
/** What says where a part stands in the box around it. */
const PLACE = ['position', 'left', 'top', 'right', 'bottom', 'margin', 'margin-left', 'margin-top', 'margin-right', 'margin-bottom', 'flex', 'flex-grow', 'flex-shrink', 'flex-basis', 'align-self', 'order', 'grid-column', 'grid-row', 'z-index', 'min-width', 'max-width', 'min-height', 'max-height'];
const inPx = (v: string | undefined) => !!v && /^-?[\d.]+px$/.test(v.trim());
const computed = (el: Element) => el.ownerDocument.defaultView!.getComputedStyle(el);

/** The style of a part as it must be when nothing is around it. */
function ownStyle(el: Element, node: ElementNode): Record<string, string> {
  const cs = computed(el);
  const style = Object.fromEntries(Object.entries(node.style ?? {}).filter(([k]) => !PLACE.includes(k)));
  for (const k of INHERITED) {
    if (style[k] !== undefined) continue;
    // The nearest box that says it, in its own words: a colour of the palette stays one.
    const own = said(node.id, k);
    if (own !== undefined) style[k] = /[\d.](em|%)$/.test(own.trim()) ? cs.getPropertyValue(k) : own;
  }
  if (node.tag !== 'svg' && !inPx(style['font-size'])) style['font-size'] = cs.fontSize;
  for (const [k, v] of Object.entries(style)) if (/^(padding|gap|row-gap|column-gap)/.test(k) && v.includes('%')) style[k] = cs.getPropertyValue(k);
  if (cs.display === 'inline' && node.tag !== 'svg') style.display = 'block';
  // A one-line text gets a hair more room, so that it does not break.
  style.width = `${round((parseFloat(cs.width) || boxOf(el).w) + (isText(el) ? 0.5 : 0))}px`;
  if (!isText(el)) style.height = `${round(parseFloat(cs.height) || boxOf(el).h)}px`;
  else delete style.height;
  return { ...style, position: 'absolute', left: '0px', top: '0px' };
}

/** Parts inside that were placed against something further out are placed against the copy. */
function holdInside(el: Element, node: ElementNode): ElementNode {
  const box = boxOf(el);
  const placed = new Map<string, Record<string, string>>();
  for (const c of Array.from(el.querySelectorAll<HTMLElement>('[data-vb-id]'))) {
    if (isDrawn(c) || computed(c).position !== 'absolute' || !c.offsetParent || el.contains(c.offsetParent)) continue;
    const b = boxOf(c);
    placed.set(idOf(c), { left: `${round(b.x - box.x)}px`, top: `${round(b.y - box.y)}px`, width: computed(c).width, height: computed(c).height });
  }
  if (!placed.size) return node;
  const visit = (n: Node): Node => {
    if (!isElementNode(n)) return n;
    const at = placed.get(n.id);
    return { ...n, ...(at ? { style: { ...omit(n.style ?? {}, 'right', 'bottom'), ...at } } : {}), ...(n.children ? { children: n.children.map(visit) } : {}) };
  };
  return visit(node) as ElementNode;
}

/** A shape or word of a drawing, in a small drawing of its own: the same groups around it, and only its own area. */
function outOfDrawing(el: SVGGraphicsElement, node: ElementNode): ElementNode {
  const svg = outerSvg(el);
  const at = svg.getScreenCTM()!;
  const r = el.getBoundingClientRect();
  const k = Math.hypot(at.a, at.b) || 1;
  const own = computed(el);
  const pad = own.stroke === 'none' ? 0 : ((parseFloat(own.strokeWidth) || 0) * Math.hypot(el.getCTM()?.a ?? k, el.getCTM()?.b ?? 0)) / 2 + 1;
  const [w, h] = [Math.max(r.width, 1) + 2 * pad, Math.max(r.height, 1) + 2 * pad];
  const corner = new (el.ownerDocument.defaultView as Window & typeof globalThis).DOMPoint(r.left - pad, r.top - pad).matrixTransform(at.inverse());
  const chain = chainNow(node.id).filter(isElementNode);
  const outer = chain.find((n) => n.id === idOf(svg))!;
  const inner = chain.slice(1, chain.indexOf(outer)).reduce<Node>((child, g) => ({ ...g, children: [child] }), node);
  const defs = (outer.children ?? []).filter((n) => isElementNode(n) && n.tag === 'defs');
  const look = Object.fromEntries(Object.entries(outer.style ?? {}).filter(([key]) => ['color', 'opacity', 'font-family', 'font-weight'].includes(key)));
  const attrs = omit(outer.attrs ?? {}, 'viewBox', 'width', 'height');
  return {
    id: outer.id, tag: 'svg', name: node.name ?? 'Shape',
    attrs: { ...attrs, viewBox: [corner.x, corner.y, w / k, h / k].map((v) => round(v, 3)).join(' ') },
    style: { ...look, position: 'absolute', left: '0px', top: '0px', width: `${round(w)}px`, height: `${round(h)}px`, overflow: 'visible' },
    children: [...defs, inner],
  };
}

function takeOut(id: string): Copy | null {
  const [el, node] = [elementFor(id), nodeOf(id)];
  if (!el || !node) return null;
  const f = frameOf(el);
  const claims = design()?.claims ?? [];
  const done = (n: Node): Copy => ({ ...copyNode(n, newPartId(), claims), at: { x: f.cx, y: f.cy }, ...(node.group ? { group: node.group } : {}) });
  if (isDrawn(el)) return done(outOfDrawing(el, node as ElementNode));
  const { position, ...rest } = omit(node, 'move');
  if (isElementNode(node)) return done(holdInside(el, { ...(rest as ElementNode), style: ownStyle(el, node) }));
  // Pictures and icons have no style of their own: they stand by their place on the slide.
  const w = kindOf(node) === 'image' ? (node as { frame: { w: number } }).frame.w : kindOf(node) === 'icon' ? (node as { size: number }).size : f.w;
  return done({ ...rest, position: { ...(position ?? { x: 0, y: 0, z: 0 }), w: position?.w ?? w, home: { parentId: node.id, afterId: null } } } as Node);
}

/** The parts of a selection in the order they are drawn. */
function inOrder(ids: string[]): string[] {
  return [...ids].sort((a, b) => { const [p, q] = [elementFor(a), elementFor(b)]; return p && q && p.compareDocumentPosition(q) & 4 ? -1 : 1; });
}

export function takeCopy(ids: string[]): Clip | null {
  const { loaded, pageId } = useCarousel.getState();
  if (!loaded || !pageId) return null;
  const parts = inOrder(ids).map(takeOut).filter((c) => c !== null);
  return parts.length ? { projectId: loaded.projectId, pageId, parts } : null;
}

/** The highest layer on the slide that has a number: what is new goes on top of it. */
export function topLayer(): number {
  const root = elementFor(pageNow()?.root.id ?? null);
  return root ? Math.max(0, ...Array.from(root.children).map((c) => Number.parseInt(computed(c).zIndex, 10) || 0)) : 0;
}

/** Puts parts on the open slide, on top, each with its middle `by` from where it was. Gives their new ids. `key`: keeps the edit open for more. */
export function put(clip: Clip, by: Point, label: string, key?: string): string[] {
  const page = pageNow();
  if (!page) return [];
  const z = topLayer();
  const groups = new Map<string, string>();
  const made = clip.parts.map((c) => {
    const { node, claims } = copyNode(c.node, newPartId(), c.claims);
    if (c.group && clip.parts.filter((o) => o.group === c.group).length > 1) {
      if (!groups.has(c.group)) groups.set(c.group, newGroupId());
      node.group = groups.get(c.group)!;
    }
    if (isElementNode(node)) { if (z) node.style = { ...node.style, 'z-index': String(z) }; }
    else if (node.position) node.position = { ...node.position, z, home: { parentId: page.root.id, afterId: null } };
    return { node, claims, at: c.at };
  });
  const own = key ?? `put:${newKey()}`;
  const ops = made.map(({ node, claims }): Operation => ({ op: 'insert', parentId: page.root.id, node, ...(claims.length ? { claims } : {}) }));
  if (!edit(ops, { label, key: own, idleMs: 600_000 })) return [];
  redraw(page.id, true);
  const ids = made.map((m) => m.node.id);
  adjust(ids, label, (parts) => parts.flatMap((p) => {
    const { at } = made.find((m) => m.node.id === p.node.id)!;
    const now = frameOf(p.el);
    const m = new Mover(p);
    m.to(at.x + by.x - now.cx, at.y + by.y - now.cy);
    return m.ops();
  }), own);
  if (!key) closeEdit(own);
  choose(ids);
  return ids;
}

/** A copy beside its original stands a little lower and to the right, but not off the slide. */
const BESIDE = 24;
export function duplicate(ids: string[]): void {
  const clip = takeCopy(ids);
  if (!clip) return;
  put(clip, beside(ids), `Duplicate ${nameAll(ids)}`);
}
function beside(ids: string[]): Point {
  const boxes = ids.map(elementFor).filter((e) => !!e).map((e) => around(frameOf(e!)));
  if (!boxes.length) return { x: BESIDE, y: BESIDE };
  const b = unionOf(boxes);
  return { x: b.x + b.w + BESIDE > 1080 && b.x >= BESIDE ? -BESIDE : BESIDE, y: b.y + b.h + BESIDE > 1350 && b.y >= BESIDE ? -BESIDE : BESIDE };
}

/** Alt and a drag: the copy goes with the pointer, the original stays. */
export function startCopy(ids: string[]): boolean {
  const clip = takeCopy(ids);
  if (!clip) return false;
  const key = `copy:${newKey()}`;
  const made = put(clip, { x: 0, y: 0 }, `Copy ${nameAll(ids)}`, key);
  return made.length > 0 && startMove(made, key);
}

// ── The clipboard ────────────────────────────────────────────────────────────────────────────────────────────────

const TYPE = 'text/x-carousel';
/** The last copy of this tab, for "Paste" in a menu, where the browser does not hand out its clipboard. */
let last: { clip: Clip; times: number } | null = null;
export const canPaste = (): boolean => !!last;

export function copyParts(ids: string[], data?: DataTransfer): void {
  const clip = takeCopy(ids);
  if (!clip) return;
  last = { clip, times: 0 };
  data?.setData(TYPE, JSON.stringify(clip));
  data?.setData('text/plain', clip.parts.map((c) => wordsIn(c.node)).filter(Boolean).join('\n'));
}
const wordsIn = (n: Node): string => (isElementNode(n) ? (n.runs ? n.runs.map((r) => r.text).join('') : (n.children ?? []).map(wordsIn).filter(Boolean).join('\n')) : '');

/** What was copied in this carousel, on the open slide. False when there is nothing of ours in the clipboard. */
export function pasteParts(data?: DataTransfer): boolean {
  const { loaded, pageId } = useCarousel.getState();
  const raw = data?.getData(TYPE);
  if (data && !raw) return false;
  if (raw && raw !== JSON.stringify(last?.clip)) {
    try { last = { clip: JSON.parse(raw) as Clip, times: 0 }; } catch { return false; }
  }
  if (!last || !loaded) return false;
  const { clip } = last;
  // Pictures belong to their carousel, so in another one those parts stay out.
  const parts = clip.projectId === loaded.projectId ? clip.parts : clip.parts.filter((c) => !JSON.stringify(c.node).includes('"asset"'));
  if (!parts.length) return false;
  const n = clip.pageId === pageId ? ++last.times : 0;
  put({ ...clip, parts }, { x: BESIDE * n, y: BESIDE * n }, 'Paste');
  return true;
}
