'use client';

import { renderPage } from '@vb/renderer';
import { frameOf, boxOf, type Box, type Point } from './geometry';
import { morphPage } from './morph';
import { LivePart } from './part';
import { elementOf, idOf, parentPart } from './pick';
import { nodeOf, useCarousel, useLive } from './store';

/** The slides on the screen, each a document of its own, drawn by the backend's renderer. */

const docs = new Map<string, Document>();
const shown = new WeakMap<Document, string>();

export function slideHtml(pageId: string): string {
  const { view, loaded } = useCarousel.getState();
  return view && loaded && view.design.pages.some((p) => p.id === pageId) ? renderPage(view.design, pageId, loaded.ctx) : '';
}

export function mountSlide(pageId: string, doc: Document): () => void {
  docs.set(pageId, doc);
  redraw(pageId);
  // The size of a text is only right once its font is there.
  const again = () => { refreshFrame(); useLive.setState((s) => ({ drawn: s.drawn + 1 })); };
  void doc.fonts.ready.then(again);
  doc.fonts.addEventListener('loadingdone', again);
  return () => {
    doc.fonts.removeEventListener('loadingdone', again);
    if (docs.get(pageId) === doc) docs.delete(pageId);
  };
}

/** Draws what changed. Nothing is drawn while a part is held: its element shows the change already. */
export function redraw(pageId: string, force = false): void {
  const doc = docs.get(pageId);
  if (!doc || useLive.getState().busy) return;
  const html = slideHtml(pageId);
  if (!html || (!force && shown.get(doc) === html)) return;
  morphPage(doc, html);
  shown.set(doc, html);
  if (pageId === useCarousel.getState().pageId) refreshFrame();
  useLive.setState((s) => ({ drawn: s.drawn + 1 }));
}

export const docOf = (pageId: string | null): Document | null => (pageId && docs.get(pageId)) || null;
export const activeDoc = (): Document | null => docOf(useCarousel.getState().pageId);
export const elementFor = (id: string | null): Element | null => { const doc = activeDoc(); return id && doc ? elementOf(doc, id) : null; };

export function refreshFrame(): void {
  const el = elementFor(useCarousel.getState().selection);
  useLive.setState({ frame: el ? frameOf(el) : null });
}

/** A part to be changed live, or null when it is not on the open slide. */
export function livePart(id: string): LivePart | null {
  const [el, node, { view, loaded }] = [elementFor(id), nodeOf(id), useCarousel.getState()];
  return el && node && view && loaded ? new LivePart(el, node, loaded.ctx, view.design.tokens) : null;
}

/** Boxes of the other parts that a part can line up with: those beside it, and the boxes around it. */
export function neighbours(id: string): Box[] {
  const el = elementFor(id);
  if (!el) return [];
  const up = parentPart(el);
  const root = el.closest('[data-vb-page]')!.querySelector(':scope > [data-vb-id]')!;
  const beside = Array.from((up ?? root).children);
  const top = up ? Array.from(root.children) : [];
  const page = root.getBoundingClientRect();
  return [...new Set([...beside, ...top])]
    .filter((x) => x !== el && x.hasAttribute('data-vb-id') && x.getAttribute('data-role') !== 'decoration')
    .map(boxOf)
    // A box as large as the slide has the slide's own lines.
    .filter((b) => b.w > 0 && b.h > 0 && (b.w < page.width - 2 || b.h < page.height - 2));
}

export const nameOf = (id: string): string => {
  const node = nodeOf(id);
  if (!node) return '';
  const kind = 'type' in node && node.type && node.type !== 'element' ? node.type : 'tag' in node ? (node.runs ? 'text' : node.tag === 'svg' ? 'drawing' : 'part') : 'part';
  const label = node.name ?? node.role ?? kind;
  return label.charAt(0).toUpperCase() + label.slice(1);
};

export type { Point };
export { idOf };
