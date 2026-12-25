'use client';

import { isPinned, nameAll, newPageId, nodeOf, pageNow } from '@vb/hands';
import { planSlides, type SlideChange } from '@vb/ops';
import type { BackgroundLayer, Operation } from '@vb/schema';
import { endNudge, settleGestures } from './gestures';
import { choose, design, edit, goTo, notify, select, useCarousel } from './store';
import { stopTyping } from './typing';

const settle = () => { settleGestures(); stopTyping(); };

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
