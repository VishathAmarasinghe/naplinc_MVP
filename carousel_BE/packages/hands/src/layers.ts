import type { Node, Operation } from '@vb/schema';
import { boxOf, isDrawn, touches, type Box } from './geometry.ts';
import { isElementNode, kindOf } from './part.ts';
import { chainNow, closeEdit, design, discardEdit, edit, elementFor, homeOf, nameAll, notify, pageNow, redraw } from './stage.ts';

/** What lies over what. Parts of one box are ordered among each other; what is inside a part goes with it. */

export type Step = 'front' | 'forward' | 'backward' | 'back';
type Item = { id: string; node: Node; el: Element; /** Painted in this order: number first, then place in the document. */ z: number };

/** The parts in the same box, the lowest first. */
export function siblings(id: string): Item[] {
  const parent = chainNow(id)[1];
  return parent && isElementNode(parent) ? inside(parent) : [];
}
export function inside(parent: Node): Item[] {
  if (!isElementNode(parent)) return [];
  return (parent.children ?? []).flatMap((node): Item[] => {
    const el = elementFor(node.id);
    if (!el || kindOf(node) === 'spacer' || el.tagName.toLowerCase() === 'defs') return [];
    return [{ id: node.id, node, el, z: layerOf(el) }];
  }).map((x, i) => ({ x, i })).sort((a, b) => a.x.z - b.x.z || a.i - b.i).map(({ x }) => x);
}

function layerOf(el: Element): number {
  if (isDrawn(el)) return 0;
  const cs = el.ownerDocument.defaultView!.getComputedStyle(el);
  const n = Number.parseInt(cs.zIndex, 10);
  if (Number.isFinite(n)) return n;
  // Without a number, what is placed lies over what only stands in the page.
  return cs.position !== 'static' || cs.transform !== 'none' || Number(cs.opacity) < 1 ? 0 : -0.5;
}

/** Where the part would go: past the next one that it touches, so that every step can be seen. */
export function target(order: { id: string; box: Box }[], id: string, step: Step): number {
  const at = order.findIndex((x) => x.id === id);
  if (step === 'front') return order.length - 1;
  if (step === 'back') return 0;
  const by = step === 'forward' ? 1 : -1;
  const me = order[at]!.box;
  for (let i = at + by; i >= 0 && i < order.length; i += by) if (touches(me, order[i]!.box)) return i;
  return at + by >= 0 && at + by < order.length ? at + by : at;
}

/** `behind_words`: under every text beside it, but over what covers the whole slide. */
export type LayerStep = Step | 'behind_words';
const hasWords = (el: Element) => !!el.textContent?.trim();
/** Its place under the lowest part with words in it, 0 the lowest. */
function underWords(order: Item[], id: string): number {
  const rest = order.filter((x) => x.id !== id);
  const at = rest.findIndex((x) => hasWords(x.el));
  return at < 0 ? order.findIndex((x) => x.id === id) : at;
}

export function shiftLayer(id: string, step: LayerStep): void {
  const order = siblings(id);
  const at = order.findIndex((x) => x.id === id);
  if (at < 0) return;
  const home = homeOf(id);
  if (home && home.id !== pageNow()?.id) { notify(`This part stands on slide ${design()!.pages.indexOf(home) + 1}. Change its layer there.`); return; }
  if (step === 'behind_words') { toLayer(id, underWords(order, id)); return; }
  toLayer(id, target(order.map((x) => ({ id: x.id, box: boxOf(x.el) })), id, step));
}

/** Puts a part at a place among those of its box, 0 the lowest. Nothing may move by that: it is measured, and taken back when it does. */
export function toLayer(id: string, place: number): void {
  const page = pageNow();
  const order = siblings(id);
  const at = order.findIndex((x) => x.id === id);
  if (!page || at < 0 || place === at || place < 0 || place >= order.length) return;
  const want = order.filter((x) => x.id !== id);
  want.splice(place, 0, order[at]!);
  const label = `Layer of ${nameAll([id])}`;
  for (const ops of [byOrder(order, want, id), byNumber(want)]) {
    if (!ops || !works(page.id, ops, want.map((x) => x.id), label)) continue;
    return;
  }
  notify('This part cannot go there without moving others.');
}

/** Only its place in the document changes. That is right when it takes no room there, and nobody's number says otherwise. */
function byOrder(order: Item[], want: Item[], id: string): Operation[] | null {
  const me = order.find((x) => x.id === id)!;
  const free = isDrawn(me.el) || me.el.ownerDocument.defaultView!.getComputedStyle(me.el).position === 'absolute';
  if (!free) return null;
  const parent = chainNow(id)[1]!;
  const below = want[want.findIndex((x) => x.id === id) - 1];
  return [{ op: 'move', id, parentId: parent.id, afterId: below?.id ?? null }, ...numberOf(me, null)];
}

/** Everybody gets a number. */
const byNumber = (want: Item[]): Operation[] | null => (want.some((x) => isDrawn(x.el)) ? null : want.flatMap((x, i) => numberOf(x, i + 1)));

function numberOf({ id, node, el }: Item, z: number | null): Operation[] {
  if (isDrawn(el)) return [];
  if (node.position) return node.position.z === (z ?? 0) ? [] : [{ op: 'set', id, path: 'position.z', value: z ?? 0 }];
  if (!isElementNode(node)) return []; // a picture in a row has no layer of its own
  const now = node.style?.['z-index'];
  if (z === null) return now === undefined ? [] : [{ op: 'set', id, path: 'style.z-index', value: undefined }];
  const parent = el.parentElement;
  const cs = el.ownerDocument.defaultView!.getComputedStyle(el);
  const needs = cs.position === 'static' && !/flex|grid/.test(parent ? el.ownerDocument.defaultView!.getComputedStyle(parent).display : '');
  return [...(needs ? [{ op: 'set', id, path: 'style.position', value: 'relative' } as Operation] : []), ...(now === String(z) ? [] : [{ op: 'set', id, path: 'style.z-index', value: String(z) } as Operation])];
}

const TRIAL = 'layer';
/** Makes the change; keeps it when the order is right and nothing on the slide has moved. */
function works(pageId: string, ops: Operation[], want: string[], label: string): boolean {
  if (!ops.length) return false;
  const boxes = () => { const page = pageNow(); const root = page && elementFor(page.root.id); return new Map(root ? Array.from(root.querySelectorAll('[data-vb-id]')).map((e) => [e.getAttribute('data-vb-id')!, boxOf(e)]) : []); };
  const before = boxes();
  if (!edit(ops, { label, key: TRIAL, idleMs: 600_000 })) return false;
  redraw(pageId, true);
  const after = boxes();
  const still = [...before].every(([id, a]) => { const b = after.get(id); return !!b && Math.abs(a.x - b.x) < 0.6 && Math.abs(a.y - b.y) < 0.6 && Math.abs(a.w - b.w) < 0.6 && Math.abs(a.h - b.h) < 0.6; });
  const right = siblings(want[0]!).every((x, i) => x.id === want[i]);
  if (still && right) { closeEdit(TRIAL); return true; }
  discardEdit(TRIAL);
  redraw(pageId, true);
  return false;
}
