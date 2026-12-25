'use client';

import { around, asFrame, type Box, boxOf, elementFor, frameOf, morphPage, parentPart, setStage, unionOf } from '@vb/hands';
import { renderPage } from '@vb/renderer';
import type { Design } from '@vb/schema';
import { useCarousel, useLive } from './store';

/** The slides on the screen, each a document of its own, drawn by the backend's renderer. */

const docs = new Map<string, Document>();
const shown = new WeakMap<Document, string>();

export function slideHtml(pageId: string): string {
  const { view, loaded } = useCarousel.getState();
  return view && loaded && view.design.pages.some((p) => p.id === pageId) ? renderPage(view.design, pageId, loaded.ctx) : '';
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
  morphPage(doc, html);
  shown.set(doc, html);
  if (pageId === useCarousel.getState().pageId) refreshFrame();
  useLive.setState((s) => ({ drawn: s.drawn + 1 }));
}

/** A slide as it would be in another design, until it is drawn again. */
export function showTrial(pageId: string, trial: Design): void {
  const [doc, { loaded }] = [docs.get(pageId), useCarousel.getState()];
  if (!doc || !loaded || useLive.getState().busy || !trial.pages.some((p) => p.id === pageId)) return;
  morphPage(doc, renderPage(trial, pageId, loaded.ctx));
  shown.delete(doc);
}



export function refreshFrame(): void {
  const frames = useCarousel.getState().chosen.map(elementFor).filter((el) => !!el).map((el) => frameOf(el!));
  useLive.setState({ frames, frame: frames.length > 1 ? asFrame(unionOf(frames.map(around))) : frames[0] ?? null });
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
    // A box as large as the slide has the slide's own lines.
    .filter((b) => b.w > 0 && b.h > 0 && (b.w < page.width - 2 || b.h < page.height - 2));
}

setStage({ docOf: (pageId) => (pageId && docs.get(pageId)) || null, redraw });
