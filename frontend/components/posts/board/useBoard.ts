'use client';

import * as React from 'react';
import { APIService } from '@/services/api';
import { postsService, type Board, type BoardQuery } from '@/services/postsService';

const REFRESH_MS = 30_000;
const PAGE = 30;
/** The most cards of one column that the server answers. */
export const COLUMN_MAX = 300;

export type BoardFilterValues = Pick<BoardQuery, 'authorId' | 'profileId' | 'waiting'>;
/** What keeps the board still: nothing may jump while one of these is going on. */
export type HoldReason = 'drag' | 'menu' | 'dialog' | 'move';

type Loaded = { key: string; board: Board | null; error?: string };

/** The board, kept fresh while the window is visible. */
export function useBoard(workspaceId: string, filters: BoardFilterValues) {
  const { authorId, profileId, waiting } = filters;
  const key = JSON.stringify([authorId, profileId, waiting]);
  const [perColumn, setPerColumn] = React.useState(PAGE);
  const [loaded, setLoaded] = React.useState<Loaded | null>(null);
  const live = React.useRef({
    /** Of the newest request. Every other answer is thrown away. */
    number: 0,
    holds: new Set<HoldReason>(),
    /** A refresh was left out while the board was held. */
    missed: false,
    /** Loads with the filters of the last render, also for an action that started before they changed. */
    load: async () => {},
  });

  const load = React.useCallback(async () => {
    const now = live.current;
    if (now.holds.size) {
      now.missed = true;
      return;
    }
    now.number += 1;
    const { number } = now;
    try {
      const board = await postsService.board(workspaceId, { authorId, profileId, waiting, perColumn });
      if (number !== now.number) return;
      if (now.holds.size) now.missed = true;
      else setLoaded({ key, board });
    } catch (error) {
      if (number !== now.number) return;
      // A board that is on the screen stays there; the next round tries again
      setLoaded((present) =>
        present?.board && present.key === key ? present : { key, board: null, error: APIService.getErrorMessage(error) },
      );
    }
  }, [workspaceId, authorId, profileId, waiting, perColumn, key]);

  const refresh = React.useCallback(() => live.current.load(), []);

  React.useEffect(() => {
    live.current.load = load;
    const ifVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    void load();
    const timer = setInterval(ifVisible, REFRESH_MS);
    window.addEventListener('focus', ifVisible);
    document.addEventListener('visibilitychange', ifVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', ifVisible);
      document.removeEventListener('visibilitychange', ifVisible);
    };
  }, [load]);

  /** While something holds the board, nothing is refreshed. What was left out follows at the end. */
  const hold = React.useCallback(
    (reason: HoldReason, on: boolean) => {
      const now = live.current;
      if (on) now.holds.add(reason);
      else now.holds.delete(reason);
      if (now.holds.size || !now.missed) return;
      now.missed = false;
      void refresh();
    },
    [refresh],
  );

  /** Shows a change before the server has answered. Requests that are on their way no longer count. */
  const show = React.useCallback((board: Board) => {
    live.current.number += 1;
    setLoaded((present) => present && { ...present, board });
  }, []);

  return {
    board: loaded?.board ?? null,
    error: loaded?.board ? null : (loaded?.error ?? null),
    /** The filters were changed and the board on the screen is still the old one. */
    isOld: loaded !== null && loaded.key !== key,
    refresh,
    show,
    hold,
    canShowMore: perColumn < COLUMN_MAX,
    showMore: () => setPerColumn((present) => Math.min(present + PAGE, COLUMN_MAX)),
  };
}
export type BoardState = ReturnType<typeof useBoard>;
