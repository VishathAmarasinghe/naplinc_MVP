'use client';

import { planSlides, type SlideChange } from '@vb/ops';
import type { BackgroundLayer, ElementNode, Operation } from '@vb/schema';
import { endNudge, settleGestures } from './gestures';
import { newGroupId, newPageId } from './ids';
import { nameAll, nameOf } from './slides';
import { chainNow, choose, design, edit, goTo, isPinned, nodeOf, notify, pageNow, select, useCarousel, withGroup } from './store';
import { stopTyping } from './typing';

const settle = () => { settleGestures(); stopTyping(); };
const setAll = (ids: string[], path: string, value: unknown): Operation[] => ids.map((id) => ({ op: 'set', id, path, value }));

export function deleteParts(ids: string[]): void {
  endNudge();
  stopTyping();
  const free = ids.filter((id) => nodeOf(id) && !isPinned(id));
  if (!free.length) return;
  const label = `Delete ${nameAll(free)}`;
  // Deleted first: what "only here" was said about counts as long as it is selected.
  edit(free.map((id): Operation => ({ op: 'delete', id })), { label });
  choose(ids.filter((id) => !free.includes(id)));
}

/** Shifted by hand from the place that its row, stack or line gives it. */
export function isShifted(id: string): boolean {
  const node = nodeOf(id) as ElementNode | null;
  return !!(node?.move && (node.move.x || node.move.y)) || (node?.style?.position === 'relative' && !!(parseFloat(node.style.left ?? '') || parseFloat(node.style.top ?? '')));
}

export function backToPlace(id: string): void {
  endNudge();
  const paths = nodeOf(id)?.move ? ['move'] : ['style.position', 'style.left', 'style.top'];
  edit(paths.map((path): Operation => ({ op: 'set', id, path, value: undefined })), { label: `${nameOf(id)} back to its place` });
}

// ── Several parts as one ─────────────────────────────────────────────────────────────────────────────────────────

/** All of these, and nothing else, belong together. */
export function isGroup(ids: string[]): boolean {
  const group = ids.length > 1 ? nodeOf(ids[0]!)?.group : undefined;
  return !!group && ids.every((id) => nodeOf(id)?.group === group) && withGroup(ids[0]!).length === ids.length;
}
export function group(ids: string[]): void {
  settle();
  if (ids.length > 1) edit(setAll(ids, 'group', newGroupId()), { label: `Group ${nameAll(ids)}` });
}
export function ungroup(ids: string[]): void {
  settle();
  const all = [...new Set(ids.flatMap(withGroup))].filter((id) => nodeOf(id)?.group);
  if (all.length) edit(setAll(all, 'group', undefined), { label: 'Ungroup' });
}

// ── Locked, hidden, named ────────────────────────────────────────────────────────────────────────────────────────

export function setPinned(ids: string[], on: boolean): void {
  settle();
  // Something inside a locked part is unlocked there, where the lock is.
  const at = on ? ids : [...new Set(ids.flatMap((id) => chainNow(id).filter((n) => n.pinned).map((n) => n.id)))];
  if (at.length) edit(setAll(at, 'pinned', on ? true : undefined), { label: `${on ? 'Lock' : 'Unlock'} ${nameAll(at)}` });
}
export function setHidden(ids: string[], on: boolean): void {
  settle();
  edit(setAll(ids, 'hidden', on ? true : undefined), { label: `${on ? 'Hide' : 'Show'} ${nameAll(ids)}` });
}
export function rename(id: string, name: string): void {
  const next = name.trim().slice(0, 40);
  if (next && next !== nameOf(id)) edit([{ op: 'set', id, path: 'name', value: next }], { label: `Rename ${nameOf(id)}` });
}

/** Everything on the slide that can be changed. */
export function selectAll(): void {
  settle();
  const page = pageNow();
  if (page) choose((page.root.children ?? []).filter((n) => !n.pinned && !n.hidden && !('type' in n && n.type === 'spacer')).map((n) => n.id));
}

// ── Slides ───────────────────────────────────────────────────────────────────────────────────────────────────────

const LABEL: Record<SlideChange['op'], string> = { add: 'Add slide', duplicate: 'Duplicate slide', delete: 'Delete slide', move: 'Move slide' };

/** One change of the slides, with the numbers on all of them put right in the same step. */
export function changeSlides(change: SlideChange): void {
  settle();
  const d = design();
  const { loaded } = useCarousel.getState();
  if (!d || !loaded) return;
  const plan = planSlides(d, change, (id) => loaded.steps.includes(id));
  if (!plan.ok) { notify(plan.why); return; }
  if (!plan.ops.length) return;
  // The server does the same with its own list; a step that is copied is a step.
  if (change.op === 'duplicate' && loaded.steps.includes(change.pageId)) useCarousel.setState({ loaded: { ...loaded, steps: [...loaded.steps, change.as] } });
  if (change.op === 'delete') { select(null); goTo(plan.open); }
  if (edit(plan.ops, { label: LABEL[change.op] })) goTo(plan.open);
}
export const addSlide = (afterId: string): void => changeSlides({ op: 'add', afterId, as: newPageId() });
export const duplicateSlide = (pageId: string): void => changeSlides({ op: 'duplicate', pageId, as: newPageId() });
export const deleteSlide = (pageId: string): void => changeSlides({ op: 'delete', pageId });
export const moveSlide = (pageId: string, to: number): void => changeSlides({ op: 'move', pageId, to });

export function setBackground(pageId: string, layers: BackgroundLayer[], slider = false): void {
  edit([{ op: 'setBackground', pageId, layers }], { label: 'Change background', ...(slider ? { key: `background:${pageId}` } : {}) });
}
