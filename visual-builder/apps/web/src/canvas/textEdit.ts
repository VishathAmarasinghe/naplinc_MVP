import { deepEqual, findNode } from '@vb/ops';
import { renderRuns } from '@vb/renderer';
import type { Run } from '@vb/schema';
import { useProject } from '../state/projectStore.ts';
import type { CanvasBridge } from './bridge.ts';
import { charOffset, domPosition, domToRuns, normalizeRuns } from './domToRuns.ts';

export type Mark = 'primary' | 'accent';

/** A collapsed range at a page point: the standard caretPositionFromPoint, or Chrome's older caretRangeFromPoint. */
function caretAt(doc: Document, x: number, y: number): Range | null {
  const d = doc as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: globalThis.Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  const pos = d.caretPositionFromPoint?.(x, y);
  if (pos) {
    const r = doc.createRange();
    r.setStart(pos.offsetNode, pos.offset);
    return r;
  }
  return d.caretRangeFromPoint?.(x, y) ?? null;
}

/** Replaces the current selection with plain text; `\n` becomes `<br>`. */
function insertPlain(doc: Document, root: HTMLElement, text: string): void {
  const sel = doc.getSelection();
  if (!sel || sel.rangeCount === 0 || !root.contains(sel.getRangeAt(0).startContainer)) return;
  const range = sel.getRangeAt(0);
  range.deleteContents();
  const frag = doc.createDocumentFragment();
  let last: globalThis.Node | null = null;
  text.replace(/\r\n?/g, '\n').split('\n').forEach((line, i) => {
    if (i > 0) frag.appendChild((last = doc.createElement('br')));
    if (line) frag.appendChild((last = doc.createTextNode(line)));
  });
  if (!last) return;
  range.insertNode(frag);
  range.setStartAfter(last);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}

function editingRoot(doc: Document): { root: HTMLElement; start: number; end: number } | null {
  const sel = doc.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (range.collapsed) return null;
  const c = range.commonAncestorContainer;
  const el = (c.nodeType === 1 ? c : c.parentElement) as HTMLElement | null;
  const root = el?.closest<HTMLElement>('[contenteditable="true"]');
  if (!root) return null;
  return { root, start: charOffset(root, range.startContainer, range.startOffset), end: charOffset(root, range.endContainer, range.endOffset) };
}

/** Sets `mark` on characters [start, end) of the runs; `null` clears it. */
export function markRange(runs: Run[], start: number, end: number, mark: Mark | null): Run[] {
  const out: Run[] = [];
  let pos = 0;
  for (const r of runs) {
    const a = pos;
    const b = pos + r.text.length;
    pos = b;
    const s = Math.max(a, start);
    const e = Math.min(b, end);
    if (s >= e) {
      out.push(r);
      continue;
    }
    const { mark: _old, ...rest } = r;
    if (s > a) out.push({ ...r, text: r.text.slice(0, s - a) });
    out.push(mark ? { ...rest, text: r.text.slice(s - a, e - a), mark } : { ...rest, text: r.text.slice(s - a, e - a) });
    if (e < b) out.push({ ...r, text: r.text.slice(e - a) });
  }
  return normalizeRuns(out);
}

/** True when every character in [start, end) already has `mark`. */
function allMarked(runs: Run[], start: number, end: number, mark: Mark): boolean {
  let pos = 0;
  for (const r of runs) {
    const a = pos;
    pos += r.text.length;
    if (Math.max(a, start) < Math.min(pos, end) && r.mark !== mark) return false;
  }
  return true;
}

type RunStyle = { bold?: true; italic?: true; color?: string };

/** Sets (or, with undefined, removes) bold, italic or colour on characters [start, end) of the runs. */
export function styleRange(runs: Run[], start: number, end: number, key: keyof RunStyle, value: RunStyle[keyof RunStyle] | undefined): Run[] {
  const out: Run[] = [];
  let pos = 0;
  for (const r of runs) {
    const a = pos;
    const b = pos + r.text.length;
    pos = b;
    const s = Math.max(a, start);
    const e = Math.min(b, end);
    if (s >= e) {
      out.push(r);
      continue;
    }
    const { [key]: _old, ...rest } = r;
    const mid = (value === undefined ? { ...rest } : { ...rest, [key]: value }) as Run;
    if (s > a) out.push({ ...r, text: r.text.slice(0, s - a) });
    out.push({ ...mid, text: r.text.slice(s - a, e - a) });
    if (e < b) out.push({ ...r, text: r.text.slice(e - a) });
  }
  return normalizeRuns(out);
}

/** Re-renders the edited element's runs after `change`, keeping the selection on the same characters. */
function restyleSelection(doc: Document, change: (runs: Run[], start: number, end: number) => Run[]): void {
  const at = editingRoot(doc);
  if (!at) return;
  const { root, start, end } = at;
  root.innerHTML = renderRuns(change(domToRuns(root), start, end));
  const a = domPosition(root, start);
  const b = domPosition(root, end);
  const range = doc.createRange();
  range.setStart(a.node, a.offset);
  range.setEnd(b.node, b.offset);
  const sel = doc.getSelection()!;
  sel.removeAllRanges();
  sel.addRange(range);
}

/** Wraps the selected text in `span[data-mark]`, or unwraps it when it already has that mark. `null` clears any highlight. */
export function toggleMark(doc: Document, mark: Mark | null): void {
  restyleSelection(doc, (runs, start, end) =>
    mark && allMarked(runs, start, end, mark) ? markRange(runs, start, end, null) : markRange(runs, start, end, mark));
}

/** Bold or italic on the selected words; off again when they all have it. */
export function toggleWordStyle(doc: Document, key: 'bold' | 'italic'): void {
  restyleSelection(doc, (runs, start, end) => {
    let pos = 0;
    let all = true;
    for (const r of runs) {
      const a = pos;
      pos += r.text.length;
      if (Math.max(a, start) < Math.min(pos, end) && !r[key]) all = false;
    }
    return styleRange(runs, start, end, key, all ? undefined : true);
  });
}

/** A colour ($token or hex) on the selected words; `null` goes back to the part's colour. */
export function colourWords(doc: Document, color: string | null): void {
  restyleSelection(doc, (runs, start, end) => styleRange(runs, start, end, 'color', color ?? undefined));
}

/**
 * Makes the node's element editable in the iframe. Enter or blur saves, Shift+Enter breaks the line, Escape cancels,
 * paste is plain text only. Returns a function that ends editing without saving.
 */
export function startTextEdit(
  bridge: CanvasBridge,
  nodeId: string,
  onSave: (runs: Run[]) => void,
  onCancel: () => void,
  at?: { x: number; y: number },
): () => void {
  const el = bridge.element(nodeId);
  const doc = bridge.doc;
  if (!el) {
    onCancel();
    return () => {};
  }
  el.setAttribute('contenteditable', 'true');
  el.focus();
  const sel = doc.getSelection();
  if (sel) {
    const caret = at ? caretAt(doc, at.x, at.y) : null;
    const range = caret && el.contains(caret.startContainer) ? caret : doc.createRange();
    if (range !== caret) {
      range.selectNodeContents(el);
      range.collapse(false);
    }
    sel.removeAllRanges();
    sel.addRange(range);
  }

  let done = false;
  const inside = (t: EventTarget | null) => !!t && el.contains(t as globalThis.Node);
  const onKey = (e: Event) => {
    const k = e as KeyboardEvent;
    if (!inside(k.target)) return;
    if (k.key === 'Enter' && !k.shiftKey) {
      k.preventDefault();
      finish(true);
    } else if (k.key === 'Enter') {
      k.preventDefault();
      insertPlain(doc, el, '\n');
    } else if (k.key === 'Escape') {
      k.preventDefault();
      finish(false);
    }
  };
  const onPaste = (e: Event) => {
    e.preventDefault();
    const data = (e as ClipboardEvent).clipboardData;
    insertPlain(doc, el, data?.getData('text/plain') ?? '');
  };
  const onBlur = () => finish(true);
  const offKey = bridge.on('keydown', onKey);
  el.addEventListener('paste', onPaste);
  el.addEventListener('blur', onBlur);

  function finish(save: boolean) {
    if (done) return;
    done = true;
    offKey();
    el!.removeEventListener('paste', onPaste);
    el!.removeEventListener('blur', onBlur);
    const runs = domToRuns(el!);
    el!.removeAttribute('contenteditable');
    if (save) onSave(runs);
    else onCancel();
  }
  return () => finish(false);
}

/** Sends one `setRuns` for the node when the text changed. The server locks `runs` because the author is the user. */
export async function commitText(nodeId: string, runs: Run[]): Promise<void> {
  const { design, applyOps } = useProject.getState();
  const hit = design ? findNode(design, nodeId) : null;
  if (!hit) return;
  const before = (hit.node as { runs?: Run[] }).runs ?? [];
  if (deepEqual(before, runs)) return;
  await applyOps([{ op: 'setRuns', id: nodeId, runs }], 'Edit text');
}
