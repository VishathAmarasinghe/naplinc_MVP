import type { Design } from '@vb/schema';
import { boxOf, isDrawn, outerSvg, touches, type Box, type Point } from './geometry.ts';

/** Which part a click means (plan 5.1): the text, or the smallest named part, under the pointer. */

const PART = '[data-vb-id]';
export const idOf = (el: Element): string => el.getAttribute('data-vb-id')!;
const rootOf = (doc: Document): Element | null => doc.querySelector(`[data-vb-page] > ${PART}`);

export function elementOf(doc: Document, id: string): Element | null {
  return /^[\w-]+$/.test(id) ? doc.querySelector(`[data-vb-id="${id}"]`) : null;
}

export function parentPart(el: Element): Element | null {
  const up = el.parentElement?.closest(PART) ?? null;
  return up && up !== rootOf(el.ownerDocument) ? up : null;
}

export const isText = (el: Element): boolean => el.tagName.toLowerCase() === 'text' || (!isDrawn(el) && !el.querySelector(PART) && !!el.textContent?.trim() && el.tagName.toLowerCase() !== 'svg');

/** A box that shows nothing of its own: what lies under it is what the user sees and means. */
export function empty(el: Element): boolean {
  if (el.tagName.toLowerCase() === 'svg' && !isDrawn(el)) return true;
  // Pictures, icons and infographic blocks: what is in them is their own drawing and no part.
  if (isDrawn(el) || isText(el) || (el.childElementCount > 0 && !el.querySelector(PART))) return false;
  const cs = el.ownerDocument.defaultView!.getComputedStyle(el);
  return cs.backgroundImage === 'none' && /^(transparent|rgba\(.*, 0\))$/.test(cs.backgroundColor) && parseFloat(cs.borderTopWidth) === 0 && parseFloat(cs.borderLeftWidth) === 0;
}

/** The part drawn on top at a point, and the parts around it up to the page, from the inside out. */
function chainAt(doc: Document, p: Point): Element[] {
  const root = rootOf(doc);
  const seen: Element[] = [];
  for (const hit of doc.elementsFromPoint(p.x, p.y)) {
    const el = hit.closest(PART);
    if (el && el !== root && root?.contains(el) && !el.closest('defs') && !seen.includes(el)) seen.push(el);
  }
  const leaf = seen.find((el) => !empty(el)) ?? seen[0];
  const chain: Element[] = [];
  for (let el: Element | null = leaf ?? null; el; el = parentPart(el)) chain.push(el);
  return chain;
}

/** What a click selects. Inside a group or drawing that was gone into, its parts are selected one by one. */
export function pick(doc: Document, p: Point, current: string | null): string | null {
  const chain = chainAt(doc, p);
  const leaf = chain[0];
  if (!leaf) return null;
  const now = current ? elementOf(doc, current) : null;
  const level = now ? parentPart(now) : null;
  if (level) {
    const sibling = chain.find((el) => parentPart(el) === level);
    if (sibling) return idOf(sibling);
  }
  if (isText(leaf)) return idOf(leaf);
  if (isDrawn(leaf)) return idOf(outerSvg(leaf));
  return idOf(chain.find((el) => el.hasAttribute('data-name')) ?? leaf);
}

/** What a double-click goes into: the next part inside the selected one, under the pointer. */
export function deeper(doc: Document, p: Point, current: string | null): string | null {
  const chain = chainAt(doc, p);
  const i = chain.findIndex((el) => idOf(el) === current);
  return i > 0 ? idOf(chain[i - 1]!) : null;
}

export function above(doc: Document, id: string): string | null {
  const el = elementOf(doc, id);
  const up = el && parentPart(el);
  return up ? idOf(up) : null;
}

/** Ids of all parts a user can select on a page, in drawing order. */
export function selectable(design: Design, pageId: string, doc: Document): string[] {
  if (!design.pages.some((x) => x.id === pageId)) return [];
  const root = rootOf(doc);
  return root ? Array.from(root.querySelectorAll(PART)).filter((el) => !el.closest('defs') && !el.closest('[data-vb-over]') && !el.hasAttribute('data-vb-spacer')).map(idOf) : [];
}

/** As large as the page: dragging over empty space is not meant for it. */
const covers = (b: Box, page: Box) => b.w >= page.w - 2 && b.h >= page.h - 2;

/** What a frame drawn over the page selects: every part it touches. Boxes that show nothing themselves give the parts in them. */
export function touching(doc: Document, area: Box): string[] {
  const root = rootOf(doc);
  if (!root) return [];
  const page = boxOf(root);
  const visit = (el: Element): string[] => Array.from(el.children).flatMap((c) => {
    if (!c.hasAttribute('data-vb-id') || c.hasAttribute('data-vb-spacer') || c.ownerDocument.defaultView!.getComputedStyle(c).visibility === 'hidden') return [];
    const box = boxOf(c);
    const svg = c.tagName.toLowerCase() === 'svg';
    if (!svg && (empty(c) || covers(box, page)) && c.querySelector(PART)) return visit(c);
    return !covers(box, page) && box.w + box.h > 0 && touches(box, area) ? [idOf(c)] : [];
  });
  return visit(root);
}
