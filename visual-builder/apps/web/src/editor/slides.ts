import { renderPage } from '@vb/renderer';
import type { Design } from '@vb/schema';
import { around, frameOf, boxOf, unionOf, type Box, type Frame, type Point } from './geometry.ts';
import { morphPage } from './morph.ts';
import { withCsp } from '../canvas/frame.ts';
import { LivePart } from './part.ts';
import { elementOf, idOf, parentPart } from './pick.ts';
import { nodeOf, tokensNow, useEditor, useLive } from './store.ts';

/** The pages on the screen, each a document of its own, drawn by the backend's renderer. */

const docs = new Map<string, Document>();
const shown = new WeakMap<Document, string>();

export function slideHtml(pageId: string): string {
  const { view, loaded } = useEditor.getState();
  return view && loaded && view.design.pages.some((p) => p.id === pageId) ? withCsp(renderPage(view.design, pageId, loaded.ctx)) : '';
}

export function mountSlide(pageId: string, doc: Document): () => void {
  docs.set(pageId, doc);
  // Its own rule, because the attributes of a part are the renderer's.
  if (!doc.getElementById('typing')) {
    const own = doc.createElement('style');
    own.id = 'typing';
    own.textContent = '[contenteditable]{outline:none}';
    doc.head.append(own);
    doc.documentElement.spellcheck = false;
  }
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
  performance.mark('vb:redraw-start'); // the checks tell how long an edit takes
  morphPage(doc, html);
  shown.set(doc, html);
  if (pageId === useEditor.getState().pageId) refreshFrame();
  useLive.setState((s) => ({ drawn: s.drawn + 1 }));
}

/** A page as it would be in another design, until it is drawn again. */
export function showTrial(pageId: string, trial: Design): void {
  const [doc, { loaded }] = [docs.get(pageId), useEditor.getState()];
  if (!doc || !loaded || useLive.getState().busy || !trial.pages.some((p) => p.id === pageId)) return;
  morphPage(doc, renderPage(trial, pageId, loaded.ctx));
  shown.delete(doc);
}

export const docOf = (pageId: string | null): Document | null => (pageId && docs.get(pageId)) || null;
export const activeDoc = (): Document | null => docOf(useEditor.getState().pageId);
export const elementFor = (id: string | null): Element | null => { const doc = activeDoc(); return id && doc ? elementOf(doc, id) : null; };

export const asFrame = (b: Box): Frame => ({ cx: b.x + b.w / 2, cy: b.y + b.h / 2, w: b.w, h: b.h, angle: 0 });

export function refreshFrame(): void {
  const { chosen, selection, item } = useEditor.getState();
  const frames = chosen.map(elementFor).filter((el) => !!el).map((el) => frameOf(el!));
  const inside = item && itemElement(elementFor(selection), item);
  useLive.setState({ frames, item: inside ? boxOf(inside) : null, frame: frames.length > 1 ? asFrame(unionOf(frames.map(around))) : frames[0] ?? null });
}

/** A part to be changed live, or null when it is not on the open page. */
export function livePart(id: string): LivePart | null {
  const [el, node, { view, loaded }] = [elementFor(id), nodeOf(id), useEditor.getState()];
  return el && node && view && loaded ? new LivePart(el, node, loaded.ctx, tokensNow(id)) : null;
}

/** Boxes of the other parts that these can line up with: those beside them, and the boxes around them. */
export function neighbours(ids: string[]): Box[] {
  const own = ids.map(elementFor);
  const el = own[0];
  if (!el) return [];
  const up = parentPart(el);
  const root = el.closest('[data-vb-page]')!.querySelector(':scope > [data-vb-id]')!;
  const beside = Array.from((up ?? root).children);
  const top = up ? Array.from(root.children) : [];
  const page = root.getBoundingClientRect();
  return [...new Set([...beside, ...top])]
    .filter((x) => !own.some((o) => o && (o === x || x.contains(o))) && x.hasAttribute('data-vb-id') && !x.hasAttribute('data-vb-spacer') && getComputedStyle(x).visibility !== 'hidden' && x.getAttribute('data-role') !== 'decoration')
    .map(boxOf)
    // A box as large as the page has the page's own lines.
    .filter((b) => b.w > 0 && b.h > 0 && (b.w < page.width - 2 || b.h < page.height - 2));
}

/** One item of an infographic block (a bar, a step) as it is drawn. */
export function itemElement(block: Element | null, item: string): HTMLElement | null {
  return /^[\w-]+$/.test(item) ? block?.querySelector<HTMLElement>(`[data-vb-item="${item}"]`) ?? null : null;
}

export const nameOf = (id: string): string => {
  const node = nodeOf(id);
  if (!node) return '';
  const kind = 'type' in node && node.type && node.type !== 'element' ? node.type : 'tag' in node ? (node.runs ? 'text' : node.tag === 'svg' ? 'drawing' : 'part') : 'part';
  const label = node.name ?? node.role ?? kind;
  return label.charAt(0).toUpperCase() + label.slice(1);
};

/** “Title”, or “3 parts”. */
export const nameAll = (ids: string[]): string => (ids.length === 1 ? nameOf(ids[0]!) : `${ids.length} parts`);

export type { Point };
export { idOf };
