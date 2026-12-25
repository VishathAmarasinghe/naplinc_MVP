'use client';

import { useCarousel } from './store';
import type { LooksData, RunInfo } from './api';
import { useChat } from './chat/chat';
import type { Lane, Turn } from './chat/turn';

/**
 * Where a carousel is on its way (docs/carousel-frontend-plan.md, section 4). It follows from what the server knows of its
 * making, so a reload finds the right step. Until it is finished, the slides are only looked at.
 */
export type Stage = 'opening' | 'start' | 'writing' | 'words' | 'looks' | 'drawing' | 'stopped' | 'edit';

type Known = { run: RunInfo | null; stopped: RunInfo | null; turn: Turn | null; /** Nothing was ever drawn in it. */ fresh: boolean; /** The server has said what is known. */ known: boolean };
const plansLooks = (t: Turn | null) => !!t && Object.keys(t.lanes).some((k) => k === 'directions' || /^c\d+(\/|$)/.test(k));

export function stageOf({ run, stopped, turn, fresh, known }: Known): Stage {
  if (!fresh && !run) return 'edit';
  // Not "start": to somebody whose words wait here it would look as if they were gone.
  if (!known) return 'opening';
  const asks = run?.status === 'interrupted' ? run.interrupt?.kind : undefined;
  if (asks === 'pick_concept') return 'looks';
  if (asks === 'approve_copy') return plansLooks(turn) ? 'looks' : 'words';
  if (run || turn) return run?.drawing ? 'drawing' : plansLooks(turn) ? 'looks' : 'writing';
  return stopped ? (stopped.drawing ? 'drawing' : 'stopped') : 'start';
}

const isFresh = (view: ReturnType<typeof useCarousel.getState>['view']) => !!view && view.meta.latest === 1 && view.design.pages.every((p) => !p.root.children?.length);

export function useStage(): Stage {
  const fresh = useCarousel((s) => isFresh(s.view));
  const run = useChat((s) => s.run);
  const stopped = useChat((s) => s.stopped);
  const turn = useChat((s) => s.live?.entry.turn ?? null);
  const known = useChat((s) => !!s.chatId);
  return stageOf({ run, stopped, turn, fresh, known });
}
export function stageNow(): Stage {
  const { run, stopped, live, chatId } = useChat.getState();
  return stageOf({ run, stopped, turn: live?.entry.turn ?? null, fresh: isFresh(useCarousel.getState().view), known: !!chatId });
}

/** The newest picture of every slide of a look, from what its designers did in this turn. */
export function picturesOf(turn: Turn | null, conceptId: string): Record<string, string> {
  const out: Record<string, { version: number; picture: string }> = {};
  for (const lane of Object.values(turn?.lanes ?? {}) as Lane[]) for (const x of lane.items) {
    if (x.kind === 'version' && x.branch === conceptId && x.slideId && x.picture && x.version >= (out[x.slideId]?.version ?? 0)) out[x.slideId] = x;
  }
  return Object.fromEntries(Object.entries(out).map(([id, v]) => [id, v.picture]));
}

/** The looks as far as they are drawn; `id` null: it has not begun. After "three more" they are numbered on. */
export function looksSoFar(turn: Turn | null): { id: string | null; title: string; pictures: string[] }[] {
  const ids = [...new Set(Object.keys(turn?.lanes ?? {}).flatMap((k) => /^c\d+/.exec(k)?.[0] ?? []))].sort(byNumber);
  return Array.from({ length: Math.max(3, ids.length) }, (_, i) => {
    const id = ids[i] ?? null;
    return { id, title: (id && turn?.lanes[id]?.title.split(' · ')[1]) ?? '', pictures: id ? Object.entries(picturesOf(turn, id)).sort(([a], [b]) => byNumber(a, b)).map(([, p]) => p) : [] };
  });
}
const byNumber = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });
export const goodLooks = (d: LooksData) => d.concepts.filter((c) => c.thumbnail && c.status !== 'failed');
