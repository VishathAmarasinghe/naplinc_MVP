import type { PostChange, ServerPost } from '../../services/postsService';

export type SaveState =
  | { kind: 'saved' | 'waiting' | 'saving' }
  | { kind: 'error'; message: string }
  | { kind: 'conflict'; server: ServerPost };

type Options = {
  revision: number;
  save: (revision: number, change: PostChange) => Promise<{ revision: number }>;
  /** The present post when the server refused an old revision. */
  isConflict: (e: unknown) => ServerPost | null;
  /** Whether the server's post already holds this change. */
  matches: (server: ServerPost, change: PostChange) => boolean;
  /** Whether someone only moved the post on the board: its content is what this editor last knew, and it is open. */
  onlyMoved?: (server: ServerPost) => boolean;
  /** Such a move was taken over. The change is sent again on top of it. */
  onMoved?: (server: ServerPost) => void;
  onState: (state: SaveState) => void;
  /** The server understood the change and will never accept it. */
  isRefused?: (e: unknown) => boolean;
  /** A refused choice was dropped, so that the text sent with it can still be saved. */
  onRefused?: (message: string, dropped: PostChange) => void;
  errorMessage?: (e: unknown) => string;
  delayMs?: number;
};

/** Choices that the server may refuse although the text is fine. */
const CHOICES = ['statusId', 'profileId'] as const;

/**
 * Saves one post. One save at a time, never aborted; what changes meanwhile is joined and sent next.
 * After a conflict nothing is sent until `resolve`.
 */
export function createSaveQueue(options: Options) {
  const { save, isConflict, matches, onState, delayMs = 1200 } = options;
  const errorMessage = options.errorMessage ?? ((e: unknown) => (e instanceof Error ? e.message : 'Saving failed.'));

  let revision = options.revision;
  let pending: PostChange | null = null;
  let saving = false;
  let conflict = false;
  let failed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** A save that got no clear answer. It may have reached the server. */
  let unconfirmed: PostChange[] = [];
  let waiters: { resolve: () => void; reject: (e: Error) => void }[] = [];

  const stopTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  const settle = (error?: Error) => {
    const settled = waiters;
    waiters = [];
    settled.forEach((waiter) => (error ? waiter.reject(error) : waiter.resolve()));
  };
  const stop = (state: SaveState) => {
    stopTimer();
    onState(state);
    settle(new Error('The post is not saved.'));
  };

  async function send(): Promise<void> {
    stopTimer();
    if (saving || conflict) return;
    if (!pending) {
      onState({ kind: 'saved' });
      settle();
      return;
    }
    const change = pending;
    pending = null;
    saving = true;
    failed = false;
    onState({ kind: 'saving' });

    let error: unknown = null;
    try {
      revision = (await save(revision, change)).revision;
      unconfirmed = [];
    } catch (e) {
      error = e ?? new Error('Saving failed.');
    }
    saving = false;
    if (error) return handleError(error, change);
    return next();
  }

  /** After a save: at once when someone waits for `flush`, or else when the typing pauses. */
  function next(): Promise<void> | void {
    if (!pending || waiters.length || !timer) return send();
    onState({ kind: 'waiting' });
  }

  function handleError(error: unknown, change: PostChange): Promise<void> | void {
    const server = isConflict(error);
    if (server) {
      const own =
        matches(server, change) ||
        (server.revision === revision + 1 && unconfirmed.some((sent) => matches(server, sent)));
      if (!own) {
        pending = { ...change, ...pending };
        // Two choices of a status are a real conflict
        if (pending.statusId === undefined && options.onlyMoved?.(server)) {
          revision = server.revision;
          unconfirmed = [];
          options.onMoved?.(server);
          return next();
        }
        conflict = true;
        return stop({ kind: 'conflict', server });
      }
      // An earlier save did arrive, only its answer was lost
      if (!matches(server, change)) pending = { ...change, ...pending };
      revision = server.revision;
      unconfirmed = [];
      return pending && timer ? next() : send();
    }

    if (options.isRefused?.(error)) {
      const kept = { ...change };
      const dropped: PostChange = {};
      for (const key of CHOICES) {
        if (!(key in kept)) continue;
        Object.assign(dropped, { [key]: kept[key] });
        delete kept[key];
      }
      if (Object.keys(dropped).length) {
        options.onRefused?.(errorMessage(error), dropped);
        if (Object.keys(kept).length) pending = { ...kept, ...pending };
        return send();
      }
    } else {
      unconfirmed.push(change);
    }
    pending = { ...change, ...pending };
    failed = true;
    stop({ kind: 'error', message: errorMessage(error) });
  }

  return {
    /** Remembers a change and saves it when no other follows for a moment. */
    push(change: PostChange): void {
      pending = { ...pending, ...change };
      if (conflict) return;
      stopTimer();
      timer = setTimeout(() => {
        timer = null;
        void send();
      }, delayMs);
      if (!saving) onState({ kind: 'waiting' });
    },

    /** Saves now. Resolves when nothing is left to save, rejects when saving is stopped. */
    flush(): Promise<void> {
      if (conflict) return Promise.reject(new Error('The post is not saved.'));
      if (!pending && !saving) return Promise.resolve();
      return new Promise((resolve, reject) => {
        waiters.push({ resolve, reject });
        void send();
      });
    },

    /** Sends the change of a failed save again. */
    async retry(): Promise<void> {
      if (failed) await send();
    },

    /** Goes on from the server's revision: with the own changes, or without them. */
    resolve(nextRevision: number, { discard = false } = {}): void {
      revision = nextRevision;
      conflict = false;
      unconfirmed = [];
      if (discard) pending = null;
      void send();
    },

    /** The revision that the next save builds on. */
    revision: () => revision,

    /** What is not on the server yet. */
    unsaved(): PostChange {
      return pending ?? {};
    },
  };
}
