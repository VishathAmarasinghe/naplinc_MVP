'use client';

import { deepEqual } from '@vb/ops';
import { renderList, renderRuns } from '@vb/renderer';
import type { ElementNode, ListKind, Operation, Run } from '@vb/schema';
import { holdOf, keepHold } from './anchor';
import { isDrawn, type Point } from './geometry';
import { pick } from './pick';
import { charOffset, commonIn, domPosition, domToRuns, replaceIn, styleRange, type WordStyle, type WordStyles } from './runs';
import { elementFor, redraw, refreshFrame } from './slides';
import { closeEdit, edit, isPinned, nodeOf, select, useCarousel, useLive } from './store';

/** Typing on the slide itself. Every pause goes into the queue; the whole visit to the text is one undo step. */

type Session = { id: string; pageId: string; el: HTMLElement; push(): void; stop(): void };
let session: Session | null = null;

const keyFor = (id: string) => `text:${id}`;
/** So long a visit to a text without a key pressed still counts as one step. */
const IDLE_MS = 10_000;
const runsOf = (id: string): Run[] => (nodeOf(id) as ElementNode | null)?.runs ?? [];

export const canType = (id: string | null): boolean => {
  const [node, el] = [nodeOf(id) as ElementNode | null, elementFor(id)];
  return !!node?.runs && !!el && !isPinned(id);
};
/** Words in a drawing cannot take a cursor; they are typed in a small box over them. */
export const isDrawnText = (id: string | null): boolean => { const el = elementFor(id); return !!el && isDrawn(el); };

const htmlOf = (id: string, runs: Run[]): string => {
  const node = nodeOf(id) as ElementNode | null;
  return node?.list ? renderList(runs, node.list, node.style?.['text-align']) : renderRuns(runs);
};

function caretAt(doc: Document, p: Point): Range | null {
  const d = doc as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null; caretRangeFromPoint?: (x: number, y: number) => Range | null };
  const pos = d.caretPositionFromPoint?.(p.x, p.y);
  if (!pos) return d.caretRangeFromPoint?.(p.x, p.y) ?? null;
  const r = doc.createRange();
  r.setStart(pos.offsetNode, pos.offset);
  return r;
}

/** `all`: everything is chosen, so that the first key replaces it. */
export function startTyping(id: string, at?: Point, all = false): void {
  stopTyping();
  const el = elementFor(id) as HTMLElement | null;
  const { pageId } = useCarousel.getState();
  if (!el || !pageId || !canType(id)) return;
  if (isDrawn(el)) { useCarousel.setState({ editing: id, chosen: [id], selection: id, ground: false }); return; }
  const doc = el.ownerDocument;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const hold = holdOf(id);

  const push = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const runs = domToRuns(el);
    if (!runs.length || deepEqual(runs, runsOf(id))) return;
    if (edit([{ op: 'setRuns', id, runs }], { label: 'Edit text', key: keyFor(id), idleMs: IDLE_MS })) keepHold(hold, keyFor(id), 'Edit text', IDLE_MS);
  };
  // What changes the number of items of a list is done here: the browser does not know that a line is an item.
  const onBefore = (e: InputEvent) => {
    if (!(nodeOf(id) as ElementNode | null)?.list) return;
    const { start, end } = range(el);
    const pasted = e.dataTransfer?.getData('text/plain') ?? e.data ?? '';
    const runs = domToRuns(el, true);
    const text = runs.map((r) => r.text).join('');
    const put = e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak' ? '\n' : /^insert(FromPaste|FromDrop|Text)$/.test(e.inputType) && /\n/.test(pasted) ? pasted.replace(/\r\n?/g, '\n') : null;
    const back = e.inputType.startsWith('delete');
    const [from, to] = start < end || !back ? [start, end] : e.inputType.endsWith('Forward') ? [start, start + 1] : [start - 1, start];
    const joins = from >= 0 && text.slice(from, to).includes('\n');
    if (put === null && !joins) return;
    e.preventDefault();
    if (from < 0) return;
    const add = put ?? (back ? '' : pasted);
    el.innerHTML = htmlOf(id, replaceIn(runs, from, to, add));
    choose(el, from + add.length, from + add.length);
    onInput();
  };
  const onInput = () => {
    refreshFrame();
    if (timer) clearTimeout(timer);
    timer = setTimeout(push, 250);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); stopTyping(); window.focus(); return; }
    const style = (e.metaKey || e.ctrlKey) && !e.altKey ? ({ b: 'bold', i: 'italic', u: 'underline' } as const)[e.key.toLowerCase()] : undefined;
    if (style) { e.preventDefault(); toggleWords(style); }
  };
  const onDown = (e: PointerEvent) => {
    if (el.contains(e.target as Node)) return;
    stopTyping();
    select(pick(doc, { x: e.clientX, y: e.clientY }, null));
    window.focus();
  };
  const onSelect = () => useLive.setState({ words: words() });

  el.setAttribute('contenteditable', 'plaintext-only');
  el.addEventListener('beforeinput', onBefore);
  el.addEventListener('input', onInput);
  doc.addEventListener('keydown', onKey);
  doc.addEventListener('pointerdown', onDown);
  doc.addEventListener('selectionchange', onSelect);
  session = {
    id, pageId, el, push,
    stop() {
      el.removeEventListener('beforeinput', onBefore);
      el.removeEventListener('input', onInput);
      doc.removeEventListener('keydown', onKey);
      doc.removeEventListener('pointerdown', onDown);
      doc.removeEventListener('selectionchange', onSelect);
      push();
      const empty = domToRuns(el).length === 0;
      el.removeAttribute('contenteditable');
      doc.getSelection()?.removeAllRanges();
      closeEdit(keyFor(id));
      if (empty) edit([{ op: 'delete', id }], { label: 'Delete empty text' });
    },
  };
  useCarousel.setState({ editing: id, chosen: [id], selection: id, ground: false });
  doc.defaultView?.focus();
  el.focus();
  const caret = (at && caretAt(doc, at)) || null;
  const sel = doc.getSelection();
  if (sel) {
    const r = caret && el.contains(caret.startContainer) ? caret : doc.createRange();
    if (r !== caret) { r.selectNodeContents(el); if (!all) r.collapse(false); }
    sel.removeAllRanges();
    sel.addRange(r);
  }
}

export function stopTyping(): void {
  const s = session;
  session = null;
  if (!s) {
    const { editing } = useCarousel.getState();
    if (!editing) return;
    closeEdit(keyFor(editing));
    const empty = !runsOf(editing).some((r) => r.text.trim());
    useCarousel.setState({ editing: null });
    if (empty && nodeOf(editing)) edit([{ op: 'delete', id: editing }], { label: 'Delete empty text' });
    return;
  }
  s.stop();
  useCarousel.setState({ editing: null });
  useLive.setState({ words: null });
  redraw(s.pageId, true);
}

/** What was typed so far is kept, and typing goes on. */
export const keepTyping = (): void => session?.push();

/** The words of a drawing, from the box over them. */
export function typeDrawn(id: string, text: string): void {
  const [first] = runsOf(id);
  edit([{ op: 'setRuns', id, runs: [{ ...first, text: text.replace(/\s*\n\s*/g, ' ') }] }], { label: 'Edit text', key: keyFor(id), idleMs: IDLE_MS });
}

/** Where the cursor stands, in characters. */
function range(el: HTMLElement): { start: number; end: number } {
  const sel = el.ownerDocument.getSelection();
  const r = sel?.rangeCount ? sel.getRangeAt(0) : null;
  if (!r || !el.contains(r.commonAncestorContainer)) { const n = domToRuns(el, true).reduce((k, x) => k + x.text.length, 0); return { start: n, end: n }; }
  return { start: charOffset(el, r.startContainer, r.startOffset), end: charOffset(el, r.endContainer, r.endOffset) };
}

function choose(el: HTMLElement, start: number, end: number): void {
  const doc = el.ownerDocument;
  const [a, b] = [domPosition(el, start), domPosition(el, end)];
  doc.defaultView?.focus();
  el.focus();
  const r = doc.createRange();
  r.setStart(a.node, a.offset);
  r.setEnd(b.node, b.offset);
  const sel = doc.getSelection()!;
  sel.removeAllRanges();
  sel.addRange(r);
}

/** The characters chosen in the text being typed in, or null when none are. */
function words(): { start: number; end: number } | null {
  if (!session) return null;
  const sel = session.el.ownerDocument.getSelection();
  if (!sel || !sel.rangeCount || sel.isCollapsed || !session.el.contains(sel.getRangeAt(0).commonAncestorContainer)) return null;
  const r = range(session.el);
  return r.end > r.start ? r : null;
}

/** Runs and the stretch a style button works on: the chosen words, else the whole text. */
function target(id: string): { runs: Run[]; start: number; end: number; words: boolean } {
  const typing = session?.id === id;
  const runs = typing ? domToRuns(session!.el, true) : runsOf(id);
  const some = typing ? words() : null;
  return { runs, words: !!some, ...(some ?? { start: 0, end: runs.reduce((n, r) => n + r.text.length, 0) }) };
}

export function styleOfWords<K extends WordStyle>(id: string, key: K): Run[K] | undefined {
  const t = target(id);
  return commonIn(t.runs, t.start, t.end, key);
}
export const hasWords = (id: string): boolean => target(id).words;

/** Styles the chosen words, or the whole text when none are chosen. `also`: goes with it. `key`: joins the changes of one slider. */
export function styleWords(id: string, values: WordStyles, label: string, opts: { also?: Operation[]; key?: string } = {}): void {
  const { runs, start, end, words: some } = target(id);
  const next = styleRange(runs, start, end, values);
  const { also = [], key } = opts;
  if (session?.id !== id) { edit([{ op: 'setRuns', id, runs: next }, ...also], { label, ...(key ? { key } : {}) }); return; }
  const { el } = session;
  if (also.length) edit(also, { label: 'Edit text', key: keyFor(id), idleMs: IDLE_MS });
  el.innerHTML = htmlOf(id, next);
  choose(el, some ? start : end, end);
  session.push();
  useLive.setState({ words: words() });
  refreshFrame();
}

/** Every line an item with a sign before it, or plain lines again. */
export function setList(id: string, list: ListKind | undefined): void {
  const typing = session?.id === id ? session : null;
  typing?.push();
  const at = typing ? range(typing.el) : null;
  edit([{ op: 'set', id, path: 'list', value: list }], typing ? { label: 'Edit text', key: keyFor(id), idleMs: IDLE_MS } : { label: 'Change list' });
  if (typing && at) { typing.el.innerHTML = htmlOf(id, runsOf(id)); choose(typing.el, at.start, at.end); }
}

function toggleWords(key: 'bold' | 'italic' | 'underline'): void {
  if (session) styleWords(session.id, { [key]: styleOfWords(session.id, key) ? undefined : true }, 'Edit text');
}
