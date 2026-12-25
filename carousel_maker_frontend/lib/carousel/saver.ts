import { validateBlockData } from '@vb/blocks';
import { apply, deepEqual } from '@vb/ops';
import type { Design, OpBatch, Operation, ProjectMeta, SkippedOp } from '@vb/schema';
import { ApiError, type RefusedBody, type Saved, type StaleBody } from './api';

/**
 * Saving without a Save button. An edit shows at once, waits in a queue that is also kept in the browser, and is sent in the
 * background, one at a time. A lost answer is asked for again with the same id, so nothing is saved twice; a change made
 * elsewhere puts the waiting edits on top of the newest version.
 */

type OpsItem = {
  kind: 'ops'; id: string; ops: Operation[]; label?: string;
  /** Still growing: more small steps of the same kind join it, so they become one undo step. It is not sent yet. */
  open?: string;
};
type StepItem = { kind: 'undo' | 'redo'; id: string; /** The version it was first sent for. */ from?: number };
export type QueueItem = OpsItem | StepItem;

export type SaveStatus = 'saved' | 'saving' | 'offline';

type Ref = { version: number } | { design: Design };
/** The design and its undo and redo steps as they will be once everything up to here is saved. */
type Sim = { design: Design; undo: Ref[]; redo: Ref[] };

export type SaverView = { design: Design; meta: ProjectMeta; status: SaveStatus; waiting: number; canUndo: boolean; canRedo: boolean };

export type SaverDeps = {
  api: {
    applyOps(id: string, batch: OpBatch): Promise<Saved>;
    step(id: string, action: 'undo' | 'redo', from: number): Promise<Saved>;
  };
  /** Where waiting edits are kept: localStorage in the browser. */
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'> | null;
  /** Name of this tab: another tab's waiting edits are kept beside it. */
  tab: string;
  onChange(view: SaverView): void;
  /** Something the user must know: an edit that could not be kept is always named. */
  onNotice(text: string): void;
  retryMs?: number[];
};

const PREFIX = 'carousel.queue.';
const CACHED_VERSIONS = 40;
/** Own server errors repeat for the same edit; after this many it is given up, so it cannot hold back the ones behind it. */
const SERVER_ERRORS_MAX = 4;

export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** What an operation sets, when a later one that sets the same makes it needless. */
function target(op: Operation): string | null {
  switch (op.op) {
    case 'set': return `set ${op.id} ${op.path}`;
    case 'setRuns': return `runs ${op.id}`;
    case 'setBackground': return `ground ${op.pageId}`;
    case 'setPage': return `page ${op.pageId} ${Object.keys(op).sort().join()}`;
    case 'setPalette': case 'setTheme': return 'colours';
    case 'setFont': return `font ${op.role}`;
    case 'connect': return 'connect';
    default: return null;
  }
}
/** A later operation that sets the same replaces the earlier one. */
export function mergeOps(before: Operation[], next: Operation[]): Operation[] {
  const out = [...before];
  for (const op of next) {
    const what = target(op);
    // Connecting comes before the colours change, or it would not find them.
    if (what === 'connect' && out.some((o) => o.op === 'connect')) continue;
    const i = what === null ? -1 : out.findIndex((o) => target(o) === what);
    if (i >= 0) out.splice(i, 1);
    out.push(op);
  }
  return out;
}

const run = (design: Design, ops: Operation[]) => apply(design, ops, { author: 'user', validateBlock: validateBlockData });
const same = (a: Design, b: Design) => deepEqual({ ...a, version: 0 }, { ...b, version: 0 });
const describe = (s: SkippedOp[], label?: string) => `${label ? `“${label}”` : 'An edit'} could not be kept: ${s[0]?.message ?? 'the part has changed'}.`;

export class Saver {
  private saved: Saved;
  private queue: QueueItem[] = [];
  /** sims[i]: the state after queue[i]. */
  private sims: Sim[] = [];
  private versions = new Map<number, Design>();
  private sending = false;
  private offline = false;
  private fails = 0;
  private serverErrors = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private idle: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(start: Saved, private readonly deps: SaverDeps) {
    this.saved = start;
    this.remember(start);
    this.queue = this.recover();
    const first = this.queue[0];
    // The step was already taken when the tab closed.
    if (first && first.kind !== 'ops' && first.from !== undefined && first.from !== start.meta.head) this.queue.shift();
    this.replay();
    this.persist();
    void this.pump();
  }

  // ---------- what the screen shows ----------

  get view(): SaverView {
    const now = this.now();
    return {
      design: now.design, meta: this.saved.meta, waiting: this.queue.length,
      status: this.queue.length === 0 ? 'saved' : this.offline ? 'offline' : 'saving',
      canUndo: now.undo.length > 0, canRedo: now.redo.length > 0,
    };
  }

  private now(): Sim {
    return this.sims.at(-1) ?? this.start();
  }

  private start(): Sim {
    const { meta, design } = this.saved;
    return { design, undo: meta.undo.map((version) => ({ version })), redo: meta.redo.map((version) => ({ version })) };
  }

  private changed(): void {
    if (!this.closed) this.deps.onChange(this.view);
  }

  // ---------- edits ----------

  /**
   * An edit by the user. With `key`, following edits with the same key join it until `close`, a pause of `idleMs`, or
   * another edit. Returns false when nothing of it could be applied.
   */
  edit(ops: Operation[], opts: { label?: string; key?: string; idleMs?: number } = {}): boolean {
    if (!ops.length) return false;
    const last = this.queue.at(-1);
    const grows = opts.key !== undefined && last?.kind === 'ops' && last.open === opts.key;
    if (!grows) this.close();
    const base = grows ? (this.sims.at(-2) ?? this.start()) : this.now();
    const all = grows ? mergeOps((last as OpsItem).ops, ops) : ops;
    const out = run(base.design, all);
    if (out.skipped.length) this.deps.onNotice(describe(out.skipped, opts.label));
    const kept = all.filter((op) => !out.skipped.some((s) => deepEqual(s.op, op)));
    if (!out.applied.length || !kept.length) return false;
    const sim: Sim = { design: out.design, undo: [...base.undo, { design: base.design }], redo: [] };
    if (grows) {
      (last as OpsItem).ops = kept;
      this.sims[this.sims.length - 1] = sim;
    } else {
      this.queue.push({ kind: 'ops', id: newId(), ops: kept, ...(opts.label ? { label: opts.label } : {}), ...(opts.key !== undefined ? { open: opts.key } : {}) });
      this.sims.push(sim);
    }
    if (this.idle) clearTimeout(this.idle);
    this.idle = opts.key !== undefined ? setTimeout(() => this.close(), opts.idleMs ?? 700) : null;
    this.persist();
    this.changed();
    void this.pump();
    return true;
  }

  /** The growing edit is finished: it is one undo step and may be sent. */
  close(key?: string): void {
    const last = this.queue.at(-1);
    if (last?.kind !== 'ops' || last.open === undefined || (key !== undefined && last.open !== key)) return;
    delete last.open;
    if (this.idle) clearTimeout(this.idle);
    this.idle = null;
    this.persist();
    void this.pump();
  }

  /** The growing edit was broken off (Escape while dragging a copy): it is as if it had never begun. */
  discard(key: string): void {
    const last = this.queue.at(-1);
    if (last?.kind !== 'ops' || last.open !== key) return;
    if (this.idle) clearTimeout(this.idle);
    this.idle = null;
    this.queue.pop();
    this.sims.pop();
    this.persist();
    this.changed();
  }

  /** True once nothing waits any more; false when that takes longer than `ms` (no connection). */
  async flush(ms = 10_000): Promise<boolean> {
    this.close();
    this.retryNow();
    for (const end = Date.now() + ms; this.queue.length && Date.now() < end && !this.closed;) await new Promise((r) => setTimeout(r, 40));
    return this.queue.length === 0;
  }

  undo(): void { this.step('undo'); }
  redo(): void { this.step('redo'); }

  private step(kind: 'undo' | 'redo'): void {
    this.close();
    const now = this.now();
    const target = now[kind].at(-1);
    if (!target) return;
    if (this.offline && !this.designOf(target)) {
      this.deps.onNotice(`This step can be ${kind === 'undo' ? 'undone' : 'done again'} once the connection is back.`);
      return;
    }
    const item: StepItem = { kind, id: newId() };
    this.queue.push(item);
    this.sims.push(this.after(now, item));
    this.persist();
    this.changed();
    void this.pump();
  }

  // ---------- the queue on top of the saved version ----------

  private designOf(ref: Ref): Design | undefined {
    return 'design' in ref ? ref.design : this.versions.get(ref.version);
  }

  private after(sim: Sim, item: QueueItem): Sim {
    if (item.kind === 'ops') {
      const out = run(sim.design, item.ops);
      return out.applied.length ? { design: out.design, undo: [...sim.undo, { design: sim.design }], redo: [] } : sim;
    }
    const other = item.kind === 'undo' ? 'redo' : 'undo';
    const target = sim[item.kind].at(-1);
    if (!target) return sim;
    // A version this browser has not seen shows as soon as the server answers.
    return { design: this.designOf(target) ?? sim.design, [item.kind]: sim[item.kind].slice(0, -1), [other]: [...sim[other], { design: sim.design }] } as Sim;
  }

  private replay(): void {
    this.sims = [];
    for (const item of this.queue) this.sims.push(this.after(this.now(), item));
  }

  private remember(s: Saved): void {
    this.versions.delete(s.meta.head);
    this.versions.set(s.meta.head, s.design);
    while (this.versions.size > CACHED_VERSIONS) this.versions.delete(this.versions.keys().next().value!);
  }

  /** The first waiting item is saved (or dropped). */
  private settle(res: Saved): void {
    const expected = this.sims[0];
    this.queue.shift();
    this.sims.shift();
    this.saved = { meta: res.meta, design: res.design };
    this.remember(this.saved);
    // The server applies the same operations with the same code: normally nothing has to be worked out again.
    if (!expected || !same(expected.design, res.design)) this.replay();
  }

  /** The newest version from the server, when somebody else (the agent, another tab) changed it. Waiting edits stay on top. */
  refresh(res: Saved): void {
    if (this.sending || res.meta.head === this.saved.meta.head) return;
    this.saved = { meta: res.meta, design: res.design };
    this.remember(this.saved);
    this.replay();
    this.changed();
  }

  // ---------- sending ----------

  /** Send now instead of at the next try (the connection is back, or the tab is opened again). */
  retryNow(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    void this.pump();
  }

  dispose(): void {
    this.close();
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.idle) clearTimeout(this.idle);
  }

  private async pump(): Promise<void> {
    if (this.sending || this.timer || this.closed) return;
    this.sending = true;
    try {
      while (!this.closed) {
        const item = this.queue[0];
        if (!item || (item.kind === 'ops' && item.open !== undefined)) break;
        if (!(await this.send(item))) break;
        if (this.closed) break; // whoever opens the carousel next goes on from the copy in the browser
        this.persist();
        this.changed();
      }
    } finally {
      this.sending = false;
    }
  }

  /** True when the item is done with, or must be tried again at once. */
  private async send(item: QueueItem): Promise<boolean> {
    const { meta } = this.saved;
    const target = item.kind === 'ops' ? null : meta[item.kind].at(-1);
    if (item.kind !== 'ops') { item.from = meta.head; this.persist(); }
    try {
      const res = item.kind === 'ops'
        ? await this.deps.api.applyOps(meta.id, { baseVersion: meta.head, author: 'user', ops: item.ops, batchId: item.id, ...(item.label ? { label: item.label } : {}) })
        : await this.deps.api.step(meta.id, item.kind, meta.head);
      this.online();
      if (item.kind !== 'ops' && (res as Saved).post) this.deps.onNotice(`The text of the post was changed ${item.kind === 'undo' ? 'back' : 'again'}. You see it under Export.`);
      this.settle(res);
      return true;
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      const code = (e.body as { error?: string } | null)?.error;
      if (e.status === 409 && code === 'stale') {
        this.online();
        const { latest, meta: newest } = e.body as StaleBody;
        if (item.kind !== 'ops') {
          // The step was taken and only its answer was lost, or somebody else changed the carousel since.
          if (newest.head !== target) this.deps.onNotice(`The carousel was changed elsewhere, so nothing was ${item.kind === 'undo' ? 'undone' : 'done again'}.`);
          this.settle({ meta: newest, design: latest });
          return true;
        }
        this.saved = { meta: newest, design: latest };
        this.remember(this.saved);
        this.replay();
        return true;
      }
      if (e.status === 400 && code === 'invalid' && item.kind === 'ops') {
        this.online();
        const { skipped } = e.body as RefusedBody;
        this.deps.onNotice(describe(skipped ?? [], item.label));
        const rest = item.ops.filter((op) => !(skipped ?? []).some((s) => deepEqual(JSON.parse(JSON.stringify(s.op)), JSON.parse(JSON.stringify(op)))));
        if (rest.length && rest.length < item.ops.length) Object.assign(item, { ops: rest, id: newId() });
        else this.queue.shift();
        this.replay();
        return true;
      }
      const ours = code === 'internal' && ++this.serverErrors >= SERVER_ERRORS_MAX;
      if (ours || (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429)) {
        this.online();
        if (code !== 'nothing_to_undo' && code !== 'nothing_to_redo') this.deps.onNotice(`${item.kind === 'ops' && item.label ? `“${item.label}”` : 'An edit'} could not be saved: ${e.message}.`);
        this.queue.shift();
        this.replay();
        return true;
      }
      // No connection, or the server is restarting: everything stays in the queue.
      this.offline = true;
      const waits = this.deps.retryMs ?? [500, 1000, 2000, 4000, 8000, 15000];
      const wait = waits[Math.min(this.fails++, waits.length - 1)]!;
      if (!this.closed) this.timer = setTimeout(() => { this.timer = null; void this.pump(); }, wait);
      this.changed();
      return false;
    }
  }

  private online(): void {
    this.offline = false;
    this.fails = 0;
    this.serverErrors = 0;
  }

  // ---------- the copy in the browser ----------

  private get key(): string {
    return `${PREFIX}${this.saved.meta.id}.${this.deps.tab}`;
  }

  private persist(): void {
    const { storage } = this.deps;
    if (!storage) return;
    try {
      if (this.queue.length) storage.setItem(this.key, JSON.stringify(this.queue));
      else storage.removeItem(this.key);
    } catch {
      this.deps.onNotice('The browser has no room for a copy of your last edits. Keep this tab open until it says “Saved”.');
    }
  }

  /** Edits left from the last visit, also of tabs that were closed. Taking those of an open tab is harmless: ids stop a second save. */
  private recover(): QueueItem[] {
    const { storage } = this.deps;
    if (!storage) return [];
    const mine = `${PREFIX}${this.saved.meta.id}.`;
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((k): k is string => !!k && k.startsWith(mine));
    const items: QueueItem[] = [];
    for (const k of keys.sort((a, b) => Number(b === this.key) - Number(a === this.key))) {
      try {
        const left = JSON.parse(storage.getItem(k) ?? '[]') as QueueItem[];
        for (const item of left) {
          if (item.kind === 'ops') { delete item.open; items.push(item); }
          else if (k === this.key) items.push(item); // an undo has no meaning beside another tab's edits
        }
      } catch { /* not ours */ }
      if (k !== this.key) storage.removeItem(k);
    }
    return items;
  }
}
