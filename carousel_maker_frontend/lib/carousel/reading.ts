'use client';

import { create } from 'zustand';
import type { Operation, Run } from '@vb/schema';
import { api, type HardToRead } from './api';
import { redraw } from './slides';
import { design, edit, goTo, nodeOf, select, useCarousel } from './store';
import { isElementNode } from './part';

/** Which words are hard to read. The server looks at the drawn pixels, so patterns, gradients and pictures count as they look. */

export const useReading = create<{ texts: HardToRead[]; asking: boolean }>()(() => ({ texts: [], asking: false }));

let wanted = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;

/** After a change of the look: once it is saved, the slides are read again. */
export function askReading(): void {
  wanted = true;
  useReading.setState({ asking: true });
  soon();
}
function soon(): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void read(), 500);
}
async function read(): Promise<void> {
  timer = null;
  const { loaded, view } = useCarousel.getState();
  if (!wanted || running || !loaded || view?.status !== 'saved') return; // it goes on when saving is done
  wanted = false;
  running = true;
  const id = loaded.projectId;
  const answer = await api.reading(id).catch(() => null);
  running = false;
  if (useCarousel.getState().loaded?.projectId !== id) return;
  if (wanted) { soon(); return; }
  useReading.setState({ asking: false, ...(answer ? { texts: answer.texts } : {}) });
}

useCarousel.subscribe((now, was) => {
  if (now.loaded?.projectId !== was.loaded?.projectId) { wanted = false; useReading.setState({ texts: [], asking: false }); return; }
  // A list that is shown must stay true, whatever was changed.
  if (now.view?.design !== was.view?.design && was.view && useReading.getState().texts.length) wanted = true;
  if (wanted && now.view?.status === 'saved' && !running) soon();
});

export const showText = (t: HardToRead): void => { goTo(t.pageId); select(t.nodeId); };

/** The words in the colour that reads there. Words that had a colour of their own lose it. */
export function makeReadable(texts: HardToRead[]): void {
  const d = design();
  if (!d) return;
  const ops = texts.flatMap((t): Operation[] => {
    const node = nodeOf(t.nodeId);
    if (!node || !t.use || !isElementNode(node)) return [];
    const drawn = node.tag === 'text' || node.tag === 'tspan';
    const path = drawn ? (node.style?.fill !== undefined ? 'style.fill' : 'attrs.fill') : 'style.color';
    const runs = node.runs?.some((r) => r.color || r.mark === 'accent') ? node.runs.map((r): Run => ({ ...r, color: undefined, mark: r.mark === 'accent' ? undefined : r.mark })) : null;
    return [{ op: 'set', id: node.id, path, value: t.use }, ...(runs ? [{ op: 'setRuns' as const, id: node.id, runs }] : [])];
  });
  if (!ops.length || !edit(ops, { label: 'Make the words readable' })) return;
  for (const p of new Set(texts.map((t) => t.pageId))) redraw(p, true);
  askReading();
}
