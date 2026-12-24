'use client';

import { deepEqual } from '@vb/ops';
import { renderRuns } from '@vb/renderer';
import type { ElementNode, Operation, Run } from '@vb/schema';
import { isDrawn, type Point } from './geometry';
import { pick } from './pick';
import { charOffset, commonIn, domPosition, domToRuns, styleRange, type WordStyle } from './runs';
import { elementFor, redraw, refreshFrame } from './slides';
import { closeEdit, edit, nodeOf, select, useCarousel, useLive } from './store';

/** Typing on the slide itself. Every pause goes into the queue; the whole visit to the text is one undo step. */

type Session = { id: string; pageId: string; el: HTMLElement; push(): void; stop(): void };
let session: Session | null = null;

const keyFor = (id: string) => `text:${id}`;
const runsOf = (id: string): Run[] => (nodeOf(id) as ElementNode | null)?.runs ?? [];

export const canType = (id: string | null): boolean => {
  const [node, el] = [nodeOf(id) as ElementNode | null, elementFor(id)];
  return !!node?.runs && !!el && !isDrawn(el);
};

function caretAt(doc: Document, p: Point): Range | null {
  const d = doc as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null; caretRangeFromPoint?: (x: number, y: number) => Range | null };
  const pos = d.caretPositionFromPoint?.(p.x, p.y);
  if (!pos) return d.caretRangeFromPoint?.(p.x, p.y) ?? null;
  const r = doc.createRange();
  r.setStart(pos.offsetNode, pos.offset);
  return r;
}

export function startTyping(id: string, at?: Point): void {
  stopTyping();
  const el = elementFor(id) as HTMLElement | null;
  const { pageId } = useCarousel.getState();
  if (!el || !pageId || !canType(id)) return;
  const doc = el.ownerDocument;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const push = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const runs = domToRuns(el);
    if (runs.length && !deepEqual(runs, runsOf(id))) edit([{ op: 'setRuns', id, runs }], { label: 'Edit text', key: keyFor(id), idleMs: 10_000 });
  };
  const onInput = () => {
    refreshFrame();
    if (timer) clearTimeout(timer);
    timer = setTimeout(push, 250);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); stopTyping(); window.focus(); return; }
    const style = (e.metaKey || e.ctrlKey) && !e.altKey ? ({ b: 'bold', i: 'italic' } as const)[e.key.toLowerCase()] : undefined;
    if (style) { e.preventDefault(); toggleWords(style); }
  };
  const onDown = (e: PointerEvent) => {
    if (el.contains(e.target as Node)) return;
    stopTyping();
    select(pick(doc, { x: e.clientX, y: e.clientY }, null));
    window.focus();
  };
  const onSelect = () => useLive.setState({ words: chosen() });

  el.setAttribute('contenteditable', 'plaintext-only');
  el.style.outline = 'none';
  el.spellcheck = false;
  el.addEventListener('input', onInput);
  doc.addEventListener('keydown', onKey);
  doc.addEventListener('pointerdown', onDown);
  doc.addEventListener('selectionchange', onSelect);
  session = {
    id, pageId, el, push,
    stop() {
      el.removeEventListener('input', onInput);
      doc.removeEventListener('keydown', onKey);
      doc.removeEventListener('pointerdown', onDown);
      doc.removeEventListener('selectionchange', onSelect);
      push();
      const empty = domToRuns(el).length === 0;
      el.removeAttribute('contenteditable');
      el.removeAttribute('spellcheck');
      doc.getSelection()?.removeAllRanges();
      closeEdit(keyFor(id));
      if (empty) edit([{ op: 'delete', id }], { label: 'Delete empty text' });
    },
  };
  useCarousel.setState({ editing: id, selection: id });
  doc.defaultView?.focus();
  el.focus();
  const range = (at && caretAt(doc, at)) || null;
  const sel = doc.getSelection();
  if (sel) {
    const r = range && el.contains(range.startContainer) ? range : doc.createRange();
    if (r !== range) { r.selectNodeContents(el); r.collapse(false); }
    sel.removeAllRanges();
    sel.addRange(r);
  }
}

export function stopTyping(): void {
  const s = session;
  session = null;
  if (!s) return;
  s.stop();
  useCarousel.setState({ editing: null });
  useLive.setState({ words: null });
  redraw(s.pageId, true);
}

/** What was typed so far is kept, and typing goes on. */
export const keepTyping = (): void => session?.push();

/** The characters chosen in the text being typed in, or null when none are. */
function chosen(): { start: number; end: number } | null {
  if (!session) return null;
  const sel = session.el.ownerDocument.getSelection();
  if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
  const r = sel.getRangeAt(0);
  if (!session.el.contains(r.commonAncestorContainer)) return null;
  const [start, end] = [charOffset(session.el, r.startContainer, r.startOffset), charOffset(session.el, r.endContainer, r.endOffset)];
  return end > start ? { start, end } : null;
}

/** Runs and the stretch a style button works on: the chosen words, else the whole text. */
function target(id: string): { runs: Run[]; start: number; end: number; words: boolean } {
  const typing = session?.id === id;
  const runs = typing ? domToRuns(session!.el) : runsOf(id);
  const words = typing ? chosen() : null;
  return { runs, words: !!words, ...(words ?? { start: 0, end: runs.reduce((n, r) => n + r.text.length, 0) }) };
}

export function styleOfWords(id: string, key: WordStyle): Run[WordStyle] | undefined {
  const t = target(id);
  return commonIn(t.runs, t.start, t.end, key);
}
export const hasWords = (id: string): boolean => target(id).words;

/** Styles the chosen words, or the whole text when none are chosen. */
export function styleWords(id: string, key: WordStyle, value: Run[WordStyle] | undefined, label: string, also: Operation[] = []): void {
  const { runs, start, end, words } = target(id);
  const next = styleRange(runs, start, end, key, value);
  if (session?.id !== id) { edit([{ op: 'setRuns', id, runs: next }, ...also], { label }); return; }
  const { el } = session;
  const doc = el.ownerDocument;
  el.innerHTML = renderRuns(next);
  const [a, b] = words ? [domPosition(el, start), domPosition(el, end)] : [domPosition(el, end), domPosition(el, end)];
  doc.defaultView?.focus();
  el.focus();
  const range = doc.createRange();
  range.setStart(a.node, a.offset);
  range.setEnd(b.node, b.offset);
  const sel = doc.getSelection()!;
  sel.removeAllRanges();
  sel.addRange(range);
  session.push();
  if (also.length) edit(also, { label });
  useLive.setState({ words: chosen() });
  refreshFrame();
}

function toggleWords(key: 'bold' | 'italic'): void {
  if (session) styleWords(session.id, key, styleOfWords(session.id, key) ? undefined : true, key === 'bold' ? 'Bold' : 'Italic');
}
