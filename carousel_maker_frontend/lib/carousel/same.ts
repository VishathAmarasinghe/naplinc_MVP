'use client';

import { findNode, sameJob } from '@vb/ops';
import type { ElementNode, Operation, Run } from '@vb/schema';
import { create } from 'zustand';
import { askReading } from './reading';
import { redraw } from './slides';
import { design, edit, useCarousel } from './store';

/** "Only here · All slide titles": after a change of size, font or colour of a text that other slides have too. */

const ASKS = new Set(['font-size', 'font-family', 'font-weight', 'color', 'text-transform', 'letter-spacing', 'line-height']);
type Offer = { id: string; name: string; ids: string[]; values: Record<string, string | undefined> };
export const useSame = create<{ offer: Offer | null }>()(() => ({ offer: null }));

/** To be called before the change is made: what does the same job is found by how it looks until then. */
export function offerSame(id: string, values: Record<string, string | undefined>): void {
  const d = design();
  const asked = Object.entries(values).filter(([css]) => ASKS.has(css));
  if (!d || !asked.length) return;
  const { offer } = useSame.getState();
  const same = offer?.id === id ? offer : sameJob(d, id);
  useSame.setState({ offer: same && { id, name: same.name, ids: same.ids, values: { ...(offer?.id === id ? offer.values : {}), ...Object.fromEntries(asked) } } });
}
export const onlyHere = (): void => useSame.setState({ offer: null });

export function takeForAll(): void {
  const [{ offer }, d] = [useSame.getState(), design()];
  onlyHere();
  if (!offer || !d) return;
  const ops = offer.ids.flatMap((id): Operation[] => {
    const node = findNode(d, id)?.node as ElementNode | undefined;
    if (!node) return [];
    const set = Object.entries(offer.values).map(([css, value]): Operation => ({ op: 'set', id, path: `style.${css}`, value }));
    // Words with a colour of their own stay marked as they are; those in the very colour of the text follow it.
    const was = node.style?.color;
    const runs = offer.values.color && was && node.runs?.some((r) => r.color === was) ? node.runs.map((r): Run => (r.color === was ? { ...r, color: undefined } : r)) : null;
    return [...set, ...(runs ? [{ op: 'setRuns' as const, id, runs }] : [])];
  });
  if (!ops.length || !edit(ops, { label: `All ${offer.name}` })) return;
  for (const p of d.pages) redraw(p.id);
  askReading();
}

useCarousel.subscribe((now, was) => {
  const { offer } = useSame.getState();
  if (!offer) return;
  // Another part, another carousel, or a step back: the question is over.
  if (now.selection !== offer.id || now.loaded?.projectId !== was.loaded?.projectId || (now.view?.canRedo && !was.view?.canRedo)) onlyHere();
});
