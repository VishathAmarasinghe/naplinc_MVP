import { deleteParts, group, isGroup, selectAll, setPinned, ungroup } from './actions.ts';
import { addPicture, addWords, uploadPicture } from './add.ts';
import { copyParts, duplicate, pasteParts } from './copies.ts';
import { stopCropping } from './crop.ts';
import { endGesture, inGesture, nudgeBy, settleGestures } from './gestures.ts';
import { shiftLayer } from './layers.ts';
import { above } from './pick.ts';
import { activeDoc } from './slides.ts';
import { choose, isPinned, redo, select, selectItem, undo, useEditor, withGroup } from './store.ts';
import { removeItem } from './items.ts';
import { canPutStyle, putStyle, startPainting } from './style.ts';
import { stopTyping } from './typing.ts';

/** The keyboard, when nothing is being typed. */

const step = (action: () => void) => () => { settleGestures(); stopTyping(); action(); };
export const doUndo = step(undo);
export const doRedo = step(redo);

const typingIn = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable], [role=dialog], [role=menu], [role=listbox], [role=slider]');

/** One level up: from a part of a group to the group, from a part to the box around it, then nothing. */
function up(): void {
  const { chosen, selection, item, cropping, painting } = useEditor.getState();
  if (item && selection) { selectItem(selection, null); return; }
  if (painting) { useEditor.setState({ painting: null }); return; }
  if (cropping) { stopCropping(); return; }
  const doc = activeDoc();
  if (!selection || !doc) { select(null); return; }
  const all = withGroup(selection);
  if (all.length > chosen.length) choose(all); else select(above(doc, selection));
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function onKeyDown(e: KeyboardEvent): void {
  if (typingIn(e.target)) return;
  const { chosen, selection, item, view } = useEditor.getState();
  if (!view) return;
  const cmd = e.metaKey || e.ctrlKey;
  // By place on the keyboard: with Alt the key writes something else.
  const code = e.code;
  const does = (action: () => void) => { e.preventDefault(); action(); };
  if (e.key === 'Escape') {
    if (inGesture()) { endGesture(false); return; }
    settleGestures();
    up();
    return;
  }
  if (inGesture()) return;
  if (cmd && !e.altKey) {
    const key = e.key.toLowerCase();
    if (key === 'z') return does(e.shiftKey ? doRedo : doUndo);
    if (key === 'y') return does(doRedo);
    if (key === 'a') return does(selectAll);
    if (key === 'd') return does(() => { settleGestures(); if (chosen.length) duplicate(chosen); });
    if (key === 'g') return does(() => { if (e.shiftKey || isGroup(chosen)) ungroup(chosen); else group(chosen); });
  }
  if (cmd && (code === 'BracketRight' || code === 'BracketLeft') && selection) {
    return does(() => { settleGestures(); shiftLayer(selection, code === 'BracketRight' ? (e.altKey ? 'front' : 'forward') : e.altKey ? 'back' : 'backward'); });
  }
  if (cmd && e.altKey && code === 'KeyC' && selection) return does(() => startPainting(selection));
  if (cmd && e.altKey && code === 'KeyV' && chosen.length) return does(() => { const { painting } = useEditor.getState(); if (painting && chosen.some((id) => canPutStyle(id, painting))) { putStyle(chosen, painting); useEditor.setState({ painting: null }); } });
  if (e.altKey && e.shiftKey && !cmd && code === 'KeyL' && chosen.length) return does(() => setPinned(chosen, !chosen.every(isPinned)));
  if (cmd || e.altKey) return;
  const arrow = ARROWS[e.key];
  if (arrow) {
    if (chosen.length) does(() => { const by = e.shiftKey ? 10 : 1; nudgeBy(chosen, arrow[0] * by, arrow[1] * by); });
    return;
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && chosen.length) does(() => { if (item && selection) removeItem(selection, item); else deleteParts(chosen); });
}

const busyElsewhere = (e: ClipboardEvent) => typingIn(e.target) || !useEditor.getState().view || !!useEditor.getState().editing;

export function onCopy(e: ClipboardEvent): void {
  const { chosen } = useEditor.getState();
  // Words marked anywhere else on the page are copied as always.
  if (busyElsewhere(e) || !chosen.length || !e.clipboardData || !window.getSelection()?.isCollapsed) return;
  settleGestures();
  e.preventDefault();
  copyParts(chosen, e.clipboardData);
  if (e.type === 'cut') deleteParts(chosen);
}

export function onPaste(e: ClipboardEvent): void {
  if (busyElsewhere(e) || !e.clipboardData) return;
  e.preventDefault();
  settleGestures();
  if (pasteParts(e.clipboardData)) return;
  const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'));
  if (file) { void uploadPicture(file).then((a) => { if (a) addPicture(a); }); return; }
  addWords(e.clipboardData.getData('text/plain'));
}
