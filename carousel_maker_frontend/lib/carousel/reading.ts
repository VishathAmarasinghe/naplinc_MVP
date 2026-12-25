'use client';

import { setStage } from '@vb/hands';
import { create } from 'zustand';
import { readableOps } from '@vb/ops';
import type { Operation } from '@vb/schema';
import { api, type Problem } from './api';
import { askInChat } from './chat/chat';
import { redraw, slideHtml } from './slides';
import { design, edit, goTo, select, useCarousel } from './store';

/**
 * What is wrong with the slides, while they are edited: words that are cut off, hard to read or too small, and texts that
 * lie over each other. The server looks at the drawn slides; only those that changed are looked at again.
 */

type State = {
  problems: Problem[]; asking: boolean;
  /** Those the user wants as they are. */
  left: string[];
};
export const useReading = create<State>()(() => ({ problems: [], asking: false, left: [] }));
const set = useReading.setState;

export const signOf = (p: Problem): string => `${p.kind} ${p.nodeId} ${p.message}`;
/** Those that still ask for something. */
export const openProblems = (s: Pick<State, 'problems' | 'left'>): Problem[] => s.problems.filter((p) => !s.left.includes(signOf(p)));

/** After the last change; the first look waits until the slides are drawn and the user has begun. */
const [QUIET, FIRST] = [700, 1500];
/** What each slide looked like when it was looked at. */
let known = new Map<string, string>();
let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;
let missed = 0;

const drawn = () => (design()?.pages ?? []).filter((p) => p.root.children?.length);
const changed = () => drawn().map((p) => ({ id: p.id, html: slideHtml(p.id) })).filter((p) => known.get(p.id) !== p.html);

/** A change of the look says at once that the answer it has is old. */
export function askReading(): void {
  set({ asking: true });
  soon();
}
function soon(wait = QUIET): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void read(), wait);
}
async function read(): Promise<void> {
  timer = null;
  const { loaded, view } = useCarousel.getState();
  if (running || !loaded || view?.status !== 'saved') return; // it goes on when saving is done
  const id = loaded.projectId;
  const here = new Set(drawn().map((p) => p.id));
  const pages = changed();
  // A slide that was deleted takes its problems along.
  const stay = () => useReading.getState().problems.filter((p) => here.has(p.pageId));
  if (!pages.length) { set({ asking: false, problems: stay() }); return; }
  set({ asking: true });
  running = true;
  const answer = await api.problems(id, pages.map((p) => p.id)).catch(() => null);
  running = false;
  if (useCarousel.getState().loaded?.projectId !== id) return;
  // Without a connection the next change asks again, and until then a few tries.
  if (!answer) { if (++missed < 4) soon(4000 * missed); else set({ asking: false }); return; }
  missed = 0;
  const now = new Map(pages.map((p) => [p.id, slideHtml(p.id)]));
  // The answer counts for slides that are still as they were when it was asked for.
  const same = new Set(pages.filter((p) => now.get(p.id) === p.html).map((p) => p.id));
  for (const p of pages) if (same.has(p.id)) known.set(p.id, p.html);
  const order = new Map(drawn().map((p, i) => [p.id, i]));
  const problems = [...stay().filter((p) => !same.has(p.pageId)), ...answer.problems.filter((p) => same.has(p.pageId))].sort((a, b) => (order.get(a.pageId) ?? 0) - (order.get(b.pageId) ?? 0));
  const more = changed().length > 0;
  set({ problems, asking: more });
  if (more) soon();
}

const leftKey = (id: string) => `carousel.left.${id}`;
const readLeft = (id: string): string[] => { try { return JSON.parse(localStorage.getItem(leftKey(id)) ?? '[]') as string[]; } catch { return []; } };

useCarousel.subscribe((now, was) => {
  const id = now.loaded?.projectId;
  if (id !== was.loaded?.projectId) {
    if (timer) clearTimeout(timer);
    known = new Map();
    missed = 0;
    set({ problems: [], asking: false, left: id ? readLeft(id) : [] });
    if (id) soon(FIRST);
    return;
  }
  if (now.view?.status === 'saved' && !running && (now.view.design !== was.view?.design || was.view?.status !== 'saved')) soon();
});

export const showProblem = (p: Pick<Problem, 'pageId' | 'nodeId'>): void => { goTo(p.pageId); if (design() && p.nodeId) select(p.nodeId); };

const opsOf = (p: Problem): Operation[] => (p.colours ? readableOps(design()!, [{ nodeId: p.nodeId, ...p.colours }]) : p.fix ?? []);
export const canFix = (p: Problem): boolean => !!p.fix?.length || !!p.colours?.use || !!p.colours?.words;
/** The repairs, as one step. Each was tried on the slide by the server before it was offered. */
export function fixProblems(list: Problem[], label = 'Fix'): void {
  const d = design();
  if (!d) return;
  const ops = list.filter(canFix).flatMap(opsOf);
  if (!ops.length || !edit(ops, { label })) return;
  for (const p of new Set(list.map((x) => x.pageId))) redraw(p, true);
  askReading();
}
/** The words in the colour that reads there. Words that had a colour of their own lose it. */
export const makeReadable = (list: Problem[]): void => fixProblems(list, 'Make the words readable');

export function fixInChat(p: Problem): void {
  const no = (design()?.pages.findIndex((x) => x.id === p.pageId) ?? 0) + 1;
  showProblem(p);
  askInChat(`Fix “${p.name}” on slide ${no}: ${p.message.charAt(0).toLowerCase()}${p.message.slice(1)}. Leave the rest of the slide as it is.`);
}

export function leaveProblem(p: Problem, leave = true): void {
  const id = useCarousel.getState().loaded?.projectId;
  const left = [...useReading.getState().left.filter((x) => x !== signOf(p)), ...(leave ? [signOf(p)] : [])].slice(-200);
  set({ left });
  try { if (id) localStorage.setItem(leftKey(id), JSON.stringify(left)); } catch { /* only this tab knows it then */ }
}

setStage({ lookChanged: askReading });
