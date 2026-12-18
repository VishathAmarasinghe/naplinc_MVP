import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { FileStore } from './fileStore.ts';
import { applyBatch } from './opsService.ts';
import { design, tempWorkspace } from './testkit.ts';

let ws: Awaited<ReturnType<typeof tempWorkspace>>;
let store: FileStore;
beforeEach(async () => {
  ws = await tempWorkspace();
  store = new FileStore(ws.root);
});
afterEach(() => ws.cleanup());

const versionFiles = async (id: string) =>
  (await readdir(join(ws.root, 'projects', id, 'versions'))).filter((f) => /^\d{4}\.json$/.test(f));

describe('applyBatch', () => {
  test('applies a user batch, saves a version and logs it with its inverse', async () => {
    const { id } = await store.createProject({ name: 'p', design: design() });
    const r = await applyBatch(store, id, { baseVersion: 1, author: 'user', ops: [{ op: 'set', id: 'n2', path: 'style.color', value: '$accent' }] }, {});
    expect(r.status).toBe(200);
    if (r.status !== 200) return;
    expect(r.result).toMatchObject({ version: 2, skipped: [], entryId: 'e1' });
    expect(r.design.version).toBe(2);
    const log = await store.readOpsLog(id);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ id: 'e1', version: 2, baseVersion: 1, author: 'user' });
    expect(log[0]!.inverse).toHaveLength(1);
  });

  test('concurrent applyBatch calls on one project are serialised: two batches with base 1 -> one 200, one 409', async () => {
    const { id } = await store.createProject({ name: 'p', design: design() });
    const batch = (color: string) => applyBatch(store, id, { baseVersion: 1, author: 'user', ops: [{ op: 'set', id: 'n2', path: 'style.color', value: color }] }, {});
    const results = await Promise.all([batch('$accent'), batch('$ink')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const conflict = results.find((r) => r.status === 409)!;
    if (conflict.status === 409) expect(conflict.latest.version).toBe(2);
    expect(await versionFiles(id)).toHaveLength(2);
  });

  test('applyBatch user batch with a missing id -> 400 and no new version file', async () => {
    const { id } = await store.createProject({ name: 'p', design: design() });
    const r = await applyBatch(store, id, {
      baseVersion: 1, author: 'user',
      ops: [{ op: 'set', id: 'n2', path: 'style.color', value: '$accent' }, { op: 'delete', id: 'n99' }],
    }, {});
    expect(r.status).toBe(400);
    if (r.status === 400) expect(r.skipped[0]!.reason).toBe('missing');
    expect(await versionFiles(id)).toHaveLength(1);
    expect(await store.readOpsLog(id)).toEqual([]);
  });

  test('applyBatch agent batch with a locked op -> 200, skipped locked, entry logged with inverse', async () => {
    const { id } = await store.createProject({ name: 'p', design: design(['runs']) });
    const r = await applyBatch(store, id, {
      baseVersion: 1, author: 'agent', label: 'Make it pop',
      ops: [{ op: 'setRuns', id: 'n2', runs: [{ text: 'AI' }] }, { op: 'set', id: 'n2', path: 'style.color', value: '$accent' }],
    }, {});
    expect(r.status).toBe(200);
    if (r.status !== 200) return;
    expect(r.result.applied).toHaveLength(1);
    expect(r.result.skipped.map((s) => s.reason)).toEqual(['locked']);
    const [entry] = await store.readOpsLog(id);
    expect(entry).toMatchObject({ id: 'e1', author: 'agent', label: 'Make it pop' });
    expect(entry!.skipped).toHaveLength(1);
    expect(entry!.inverse).toEqual([{ op: 'set', id: 'n2', path: 'style.color', value: undefined, expect: '$accent' }].map((o) => JSON.parse(JSON.stringify(o))));
  });

  test('applyBatch with all ops skipped -> no new version, entryId null', async () => {
    const { id } = await store.createProject({ name: 'p', design: design(['runs']) });
    const r = await applyBatch(store, id, { baseVersion: 1, author: 'agent', ops: [{ op: 'setRuns', id: 'n2', runs: [{ text: 'AI' }] }] }, {});
    expect(r.status).toBe(200);
    if (r.status === 200) expect(r.result).toMatchObject({ version: 1, applied: [], entryId: null });
    expect(await versionFiles(id)).toHaveLength(1);
  });

  test('stale baseVersion -> 409 with the latest design', async () => {
    const { id } = await store.createProject({ name: 'p', design: design() });
    await applyBatch(store, id, { baseVersion: 1, author: 'user', ops: [{ op: 'set', id: 'n2', path: 'style.color', value: '$accent' }] }, {});
    const r = await applyBatch(store, id, { baseVersion: 1, author: 'user', ops: [{ op: 'set', id: 'n2', path: 'style.color', value: '$ink' }] }, {});
    expect(r.status).toBe(409);
    if (r.status === 409) expect(r.latest.version).toBe(2);
  });

  test('tolerateConflicts lets a user batch keep going past conflict skips only', async () => {
    const { id } = await store.createProject({ name: 'p', design: design() });
    const r = await applyBatch(store, id, {
      baseVersion: 1, author: 'user',
      ops: [{ op: 'set', id: 'n2', path: 'style.color', value: '$accent', expect: '$ink' }, { op: 'set', id: 'n2', path: 'name', value: 'Title' }],
    }, { tolerateConflicts: true });
    expect(r.status).toBe(200);
    if (r.status === 200) expect(r.result.skipped.map((s) => s.reason)).toEqual(['conflict']);
  });

  test('validateBlock is passed to apply', async () => {
    const d = design();
    d.pages[0]!.root.children!.push({ id: 'n3', type: 'block', block: 'compare', design: 'bars', data: { items: [] } });
    d.nextId = 4;
    const { id } = await store.createProject({ name: 'p', design: d });
    const r = await applyBatch(store, id, { baseVersion: 1, author: 'user', ops: [{ op: 'set', id: 'n3', path: 'data.unit', value: 'toolongunit' }] },
      { validateBlock: () => 'unit: at most 6 characters' });
    expect(r.status).toBe(400);
    if (r.status === 400) expect(r.skipped[0]!.message).toBe('unit: at most 6 characters');
  });
});
