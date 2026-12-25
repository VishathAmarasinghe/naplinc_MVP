import { readFileSync } from 'node:fs';
import { apply } from '@vb/ops';
import type { Design, OpBatch, Operation, ProjectMeta } from '@vb/schema';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiError, type Saved } from './api';
import { mergeOps, Saver, type QueueItem, type SaverView } from './saver';

const sample = JSON.parse(readFileSync(new URL('../../../carousel_BE/packages/schema/fixtures/sample-design.json', import.meta.url), 'utf8')) as Design;
const later = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const colour = (value: string, id = 'n2'): Operation[] => [{ op: 'set', id, path: 'style.color', value }];
const colourOf = (d: Design, id = 'n2') => (d.pages[0]!.root.children!.find((n) => n.id === id) as { style?: Record<string, string> }).style?.color;

/** Behaves like the server's store: versions, undo stacks, batch ids, stale and refused batches. */
class Server {
  versions = [structuredClone(sample)];
  meta: ProjectMeta = { id: 'p', name: 'P', createdAt: '', head: 1, latest: 1, undo: [], redo: [] };
  ids = new Map<string, number>();
  batches: OpBatch[] = [];
  /** `down`: nothing arrives. `mute`: it is saved, but the answer is lost. */
  mode: 'ok' | 'down' | 'mute' = 'ok';
  get now(): Saved { return { meta: structuredClone(this.meta), design: { ...structuredClone(this.versions[this.meta.head - 1]!), version: this.meta.head } }; }
  private answer(): Saved { if (this.mode === 'mute') { this.mode = 'ok'; throw new ApiError(0, null); } return this.now; }
  save(batch: OpBatch) {
    const out = apply(this.now.design, batch.ops, { author: batch.author });
    if (out.skipped.length) throw new ApiError(400, { error: 'invalid', skipped: out.skipped });
    this.versions.push(out.design);
    const n = this.versions.length;
    this.meta = { ...this.meta, undo: [...this.meta.undo, this.meta.head], redo: [], head: n, latest: n };
  }
  applyOps = async (_: string, raw: OpBatch): Promise<Saved> => {
    await later();
    if (this.mode === 'down') throw new ApiError(500, 'Internal Server Error');
    const batch = JSON.parse(JSON.stringify(raw)) as OpBatch;
    if (this.ids.has(batch.batchId!)) return this.answer();
    if (batch.baseVersion !== this.meta.head) throw new ApiError(409, { error: 'stale', latest: this.now.design, meta: this.now.meta });
    this.save(batch);
    this.ids.set(batch.batchId!, this.meta.head);
    this.batches.push(batch);
    return this.answer();
  };
  step = async (_: string, action: 'undo' | 'redo', from: number): Promise<Saved> => {
    await later();
    if (this.mode === 'down') throw new ApiError(0, null);
    if (from !== this.meta.head) throw new ApiError(409, { error: 'stale', latest: this.now.design, meta: this.now.meta });
    const stack = [...this.meta[action]];
    const target = stack.pop();
    if (!target) throw new ApiError(409, { error: `nothing_to_${action}` });
    const other = action === 'undo' ? 'redo' : 'undo';
    this.meta = { ...this.meta, head: target, [action]: stack, [other]: [...this.meta[other], this.meta.head] };
    return this.answer();
  };
}

class Memory {
  map = new Map<string, string>();
  get length() { return this.map.size; }
  key = (i: number) => [...this.map.keys()][i] ?? null;
  getItem = (k: string) => this.map.get(k) ?? null;
  setItem = (k: string, v: string) => void this.map.set(k, v);
  removeItem = (k: string) => void this.map.delete(k);
}

let server: Server;
let memory: Memory;
let notices: string[];
let view: SaverView;
const open = (tab = 'a') => {
  const s = new Saver(server.now, { api: server, storage: memory, tab, onChange: (v) => { view = v; }, onNotice: (t) => notices.push(t), retryMs: [5] });
  view = s.view;
  return s;
};
const settled = async (s: Saver) => { await vi.waitFor(() => expect(s.view.status).toBe('saved'), { timeout: 3000, interval: 5 }); };
beforeEach(() => { server = new Server(); memory = new Memory(); notices = []; });

describe('Saver', () => {
  test('an edit shows at once and is saved once', async () => {
    const s = open();
    s.edit(colour('#111111'));
    expect(colourOf(view.design)).toBe('#111111');
    expect(view.status).toBe('saving');
    await settled(s);
    expect(colourOf(server.now.design)).toBe('#111111');
    expect(memory.length).toBe(0);
  });

  test('a lost answer does not save the edit twice', async () => {
    const s = open();
    server.mode = 'mute';
    s.edit([{ op: 'insert', parentId: 'n1', node: { id: 'n900', tag: 'p', runs: [{ text: 'New' }] } }]);
    await settled(s);
    expect(server.versions).toHaveLength(2);
    expect(notices).toEqual([]);
  });

  test('a lost answer to undo does not undo twice', async () => {
    const s = open();
    s.edit(colour('#111111')); s.edit(colour('#222222'));
    await settled(s);
    server.mode = 'mute';
    s.undo();
    expect(colourOf(view.design)).toBe('#111111');
    await settled(s);
    expect(colourOf(server.now.design)).toBe('#111111');
    expect(notices).toEqual([]);
  });

  test('without connection edits wait, and go out in order when it is back', async () => {
    const s = open();
    server.mode = 'down';
    s.edit(colour('#111111')); s.edit(colour('#222222')); s.undo(); s.edit(colour('#333333'));
    await later(30);
    expect(view).toMatchObject({ status: 'offline', waiting: 4 });
    expect(colourOf(view.design)).toBe('#333333');
    server.mode = 'ok';
    await settled(s);
    expect(server.batches.map((b) => (b.ops[0] as { value: string }).value)).toEqual(['#111111', '#222222', '#333333']);
    s.undo();
    expect(colourOf(view.design)).toBe('#111111');
    await settled(s);
    expect(colourOf(server.now.design)).toBe('#111111');
  });

  test('a closed tab keeps its edits for the next visit, also one that was still growing', async () => {
    server.mode = 'down';
    const s = open();
    s.edit(colour('#111111'));
    s.edit([{ op: 'setRuns', id: 'n2', runs: [{ text: 'Half a wo' }] }], { key: 'text:n2' });
    s.dispose();
    server.mode = 'ok';
    const next = open('b');
    expect(colourOf(next.view.design)).toBe('#111111');
    await settled(next);
    expect(JSON.stringify(server.now.design)).toContain('Half a wo');
    expect(memory.length).toBe(0);
  });

  test('a tab closed after the save and before its answer does not save again', async () => {
    const s = open();
    const batchId = 'known-batch-1';
    memory.setItem('carousel.queue.p.a', JSON.stringify([{ kind: 'ops', id: batchId, ops: colour('#111111') }] satisfies QueueItem[]));
    server.save({ baseVersion: 1, author: 'user', ops: colour('#111111') });
    server.ids.set(batchId, 2);
    s.dispose();
    memory.setItem('carousel.queue.p.a', JSON.stringify([{ kind: 'ops', id: batchId, ops: colour('#111111') }] satisfies QueueItem[]));
    await settled(open());
    expect(server.versions).toHaveLength(2);
  });

  test('an undo taken before the reload is not taken again', async () => {
    server.save({ baseVersion: 1, author: 'user', ops: colour('#111111') });
    server.save({ baseVersion: 2, author: 'user', ops: colour('#222222') });
    memory.setItem('carousel.queue.p.a', JSON.stringify([{ kind: 'undo', id: 'u1', from: 3 }] satisfies QueueItem[]));
    await server.step('p', 'undo', 3);
    await settled(open());
    expect(server.meta.head).toBe(2);
  });

  test('a change made elsewhere stays, with the waiting edit on top', async () => {
    const s = open();
    server.save({ baseVersion: 1, author: 'agent', ops: [{ op: 'set', id: 'n1', path: 'style.gap', value: '50px' }] });
    s.edit(colour('#111111'));
    await settled(s);
    expect(server.now.design.pages[0]!.root.style!.gap).toBe('50px');
    expect(colourOf(server.now.design)).toBe('#111111');
    expect(view.design.pages[0]!.root.style!.gap).toBe('50px');
  });

  test('what cannot be kept is named, and the rest is saved', async () => {
    const s = open();
    server.save({ baseVersion: 1, author: 'agent', ops: [{ op: 'delete', id: 'n5' }] });
    s.edit([...colour('#111111'), { op: 'set', id: 'n5', path: 'style.color', value: '#222222' }], { label: 'Change colours' });
    await settled(s);
    expect(notices).toEqual([expect.stringMatching(/“Change colours” could not be kept: .*n5/)]);
    expect(colourOf(server.now.design)).toBe('#111111');
  });

  test('small steps with one key are one undo step', async () => {
    const s = open();
    for (const v of ['#111111', '#222222', '#333333']) s.edit(colour(v), { key: 'colour', idleMs: 20 });
    expect(server.batches).toHaveLength(0);
    await settled(s);
    expect(server.versions).toHaveLength(2);
    s.undo();
    expect(colourOf(view.design)).toBe(colourOf(sample));
    s.redo();
    expect(colourOf(view.design)).toBe('#333333');
    await settled(s);
  });

  test('undo works for versions from before this visit', async () => {
    for (const v of ['#111111', '#222222']) server.save({ baseVersion: server.meta.head, author: 'user', ops: colour(v) });
    const s = open();
    expect(view.canUndo).toBe(true);
    s.undo(); s.undo();
    await settled(s);
    expect(colourOf(view.design)).toBe(colourOf(sample));
    expect(view).toMatchObject({ canUndo: false, canRedo: true });
  });

  test('a long mixed series, then everything undone, gives the first design', async () => {
    const s = open();
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    for (let i = 0; i < 60; i++) {
      const what = rnd(10);
      if (what === 0) server.mode = 'mute';
      if (what === 1) { server.mode = 'down'; setTimeout(() => { server.mode = 'ok'; }, 15); }
      if (what < 7) s.edit(colour(`#${String(100000 + rnd(800000))}`, ['n2', 'n5'][rnd(2)]), rnd(3) ? {} : { key: 'k', idleMs: 5 });
      else if (what === 7) s.undo();
      else if (what === 8) s.redo();
      else await later(rnd(8));
    }
    server.mode = 'ok';
    await settled(s);
    expect({ ...server.now.design, version: 0 }).toEqual({ ...view.design, version: 0 });
    while (view.canUndo) s.undo();
    await settled(s);
    expect({ ...server.now.design, version: 0 }).toEqual({ ...server.versions[0], version: 0 });
    expect({ ...view.design, version: 0 }).toEqual({ ...server.versions[0], version: 0 });
    expect(notices).toEqual([]);
  });
});

test('the steps of one slider become one change of the look', () => {
  const ground = (opacity: number): Operation => ({ op: 'setBackground', pageId: 'p1', layers: [{ type: 'overlay', color: '$ink', opacity }] });
  const theme = (bg: `#${string}`): Operation => ({ op: 'setTheme', theme: 'own', tokens: { bg } });
  expect(mergeOps([{ op: 'connect' }, theme('#000000'), ground(0.1)], [{ op: 'connect' }, theme('#111111'), ground(0.2)])).toEqual([{ op: 'connect' }, theme('#111111'), ground(0.2)]);
});
