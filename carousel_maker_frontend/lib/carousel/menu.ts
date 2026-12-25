'use client';

import { addSlide, deleteParts, deleteSlide, duplicateSlide, group, isGroup, setPinned, ungroup } from './actions';
import { chooseFile, replacePicture, uploadPicture } from './add';
import { align, spread, type Edge } from './align';
import { askInChat, redrawInChat } from './chat/chat';
import { canPaste, copyParts, duplicate, pasteParts } from './copies';
import { isPicture, startCropping } from './crop';
import { settleGestures } from './gestures';
import { shiftLayer, siblings, type Step } from './layers';
import { design, isPinned, useCarousel } from './store';
import { putStyle, startPainting, styleKind } from './style';

/** What a right-click and the "more" button offer for the same thing. */

export type Entry =
  | { kind: 'item'; label: string; keys?: string; run: () => void; off?: boolean; danger?: boolean; ticked?: boolean }
  | { kind: 'sub'; label: string; entries: Entry[]; off?: boolean }
  | { kind: 'line' };
type Opens = { showLayers(): void; showGround(): void; margins: boolean; setMargins(on: boolean): void };

const item = (label: string, run: () => void, more: Partial<Extract<Entry, { kind: 'item' }>> = {}): Entry => ({ kind: 'item', label, run: () => { settleGestures(); run(); }, ...more });
const LINE: Entry = { kind: 'line' };
const sub = (label: string, entries: Entry[], off = false): Entry => ({ kind: 'sub', label, entries, off });

const EDGES: [Edge, string][] = [['left', 'Left'], ['center', 'Centre'], ['right', 'Right'], ['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']];
const aligning = (label: string, ids: string[]) => sub(label, EDGES.map(([edge, name]) => item(name, () => align(ids, edge))));

export async function pickPictureFor(id: string): Promise<void> {
  const file = await chooseFile();
  const asset = file && (await uploadPicture(file));
  if (asset) replacePicture(id, asset);
}

function layering(id: string, opens: Opens): Entry {
  const order = siblings(id);
  const at = order.findIndex((x) => x.id === id);
  const step = (label: string, to: Step, keys: string, off: boolean) => item(label, () => shiftLayer(id, to), { keys, off });
  const [top, bottom] = [at === order.length - 1, at === 0];
  return sub('Layer', [
    step('Bring to front', 'front', '⌥⌘]', top), step('Bring forward', 'forward', '⌘]', top), step('Send backward', 'backward', '⌘[', bottom), step('Send to back', 'back', '⌥⌘[', bottom),
    LINE, item('Show layers', opens.showLayers),
  ]);
}

const paste = () => item('Paste', () => { pasteParts(); }, { keys: '⌘V', off: !canPaste() });

function forParts(ids: string[], opens: Opens): Entry[] {
  if (ids.some(isPinned)) return [item('Copy', () => copyParts(ids), { keys: '⌘C' }), LINE, item('Unlock', () => setPinned(ids, false), { keys: '⌥⇧L' })];
  const copy = item('Copy', () => copyParts(ids), { keys: '⌘C' });
  const last = [item('Duplicate', () => duplicate(ids), { keys: '⌘D' }), item('Delete', () => deleteParts(ids), { keys: '⌫', danger: true })];
  const lock = item('Lock', () => setPinned(ids, true), { keys: '⌥⇧L' });
  const ask = item('Ask in chat', () => askInChat());
  if (ids.length > 1) {
    return [
      ask, LINE, copy, paste(), ...last, LINE,
      isGroup(ids) ? item('Ungroup', () => ungroup(ids), { keys: '⇧⌘G' }) : item('Group', () => group(ids), { keys: '⌘G' }),
      aligning('Align', ids),
      sub('Spread evenly', [item('Side by side', () => spread(ids, 'x')), item('One below the other', () => spread(ids, 'y'))], ids.length < 3),
      LINE, lock,
    ];
  }
  const id = ids[0]!;
  const { painting } = useCarousel.getState();
  const style = styleKind(id);
  return [
    ask, LINE, copy,
    ...(style ? [item('Copy style', () => startPainting(id), { keys: '⌥⌘C' })] : []),
    ...(painting && painting.kind === style ? [item('Put style', () => { putStyle([id], painting); useCarousel.setState({ painting: null }); }, { keys: '⌥⌘V' })] : []),
    paste(), ...last, LINE,
    ...(isPicture(id) ? [item('Replace picture', () => void pickPictureFor(id)), item('Move inside its frame', () => startCropping(id)), LINE] : []),
    layering(id, opens), aligning('Align to slide', ids), LINE, lock,
  ];
}

/** `at`: which slide, by its place. The cover and the closing cannot go. */
export function forSlide(pageId: string): Entry[] {
  const pages = design()?.pages ?? [];
  const at = pages.findIndex((p) => p.id === pageId);
  return [
    item('Add an empty slide', () => addSlide(pageId)),
    item('Duplicate slide', () => duplicateSlide(pageId)),
    item('Redraw this slide in chat', () => redrawInChat(pageId)),
    item('Delete slide', () => deleteSlide(pageId), { danger: true, off: at <= 0 || at === pages.length - 1 }),
  ];
}

export function entriesNow(opens: Opens): Entry[] {
  const { chosen, pageId } = useCarousel.getState();
  if (chosen.length) return forParts(chosen, opens);
  if (!pageId) return [];
  return [
    paste(), LINE, ...forSlide(pageId), LINE,
    item('Change background', opens.showGround), item('Show margins', () => opens.setMargins(!opens.margins), { ticked: opens.margins }),
  ];
}
