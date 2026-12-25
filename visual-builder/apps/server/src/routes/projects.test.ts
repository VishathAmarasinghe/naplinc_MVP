import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import sampleJson from '../../../../packages/schema/fixtures/sample-design.json' with { type: 'json' };
import { loadBrand, type Design, type ProjectMeta } from '@vb/schema';
import { FileStore } from '@vb/store';
import { createApp } from '../app.ts';

let root: string;
let app: ReturnType<typeof createApp>;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'vb-server-'));
  app = createApp({ store: new FileStore(root), brand: loadBrand(brandJson) });
});
afterEach(() => rm(root, { recursive: true, force: true }));

const json = (method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
const create = async (body: unknown = { name: 'Test post', format: 'carousel', design: sampleJson }) => {
  const res = await json('POST', '/api/projects', body);
  expect(res.status).toBe(201);
  return (await res.json()) as ProjectMeta;
};
const ops = (id: string, baseVersion: number, list: unknown[], author = 'user', label?: string) =>
  json('POST', `/api/projects/${id}/ops`, { baseVersion, author, ops: list, ...(label ? { label } : {}) });
const getDesign = async (id: string) => ((await (await app.request(`/api/projects/${id}`)).json()) as { design: Design }).design;
const strip = (d: Design) => ({ ...d, version: 0 });

describe('projects API', () => {
  test('POST then GET project returns design version 1', async () => {
    const meta = await create({ name: 'Fresh', format: 'single' });
    const res = await app.request(`/api/projects/${meta.id}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { meta: ProjectMeta; design: Design; assets: Record<string, unknown> };
    expect(body.meta.id).toBe(meta.id);
    expect(body.design.version).toBe(1);
    expect(body.design.format.kind).toBe('single');
    expect(body.assets).toEqual({});
    const list = (await (await app.request('/api/projects')).json()) as ProjectMeta[];
    expect(list.map((p) => p.id)).toEqual([meta.id]);
  });

  test('ops with stale baseVersion -> 409 with latest design', async () => {
    const { id } = await create();
    expect((await ops(id, 1, [{ op: 'set', id: 'n2', path: 'style.color', value: '$ink' }])).status).toBe(200);
    const res = await ops(id, 1, [{ op: 'set', id: 'n2', path: 'style.color', value: '$accent' }]);
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: string; latest: Design };
    expect(body.error).toBe('stale');
    expect(body.latest.version).toBe(2);
  });

  test('ops ok -> version 2, ops log has e1 with inverse', async () => {
    const { id } = await create();
    const res = await ops(id, 1, [{ op: 'set', id: 'n2', path: 'style.font-size', value: '96px' }]);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { version: number; entryId: string; design: Design };
    expect(body).toMatchObject({ version: 2, entryId: 'e1' });
    expect(body.design.version).toBe(2);
    const log = (await (await app.request(`/api/projects/${id}/ops`)).json()) as { id: string; inverse: unknown[] }[];
    expect(log.map((e) => e.id)).toEqual(['e1']);
    expect(log[0]!.inverse).toHaveLength(1);
  });

  test('ops invalid for a user batch -> 400 with skipped', async () => {
    const { id } = await create();
    const res = await ops(id, 1, [{ op: 'delete', id: 'n999' }]);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string; skipped: { reason: string }[] };
    expect(body.error).toBe('invalid');
    expect(body.skipped[0]!.reason).toBe('missing');
  });

  test('revert e1 -> version 3 equals version 1 content', async () => {
    const { id } = await create();
    const v1 = await getDesign(id);
    await ops(id, 1, [{ op: 'set', id: 'n2', path: 'style.font-size', value: '96px' }, { op: 'delete', id: 'n10' }], 'agent');
    const res = await json('POST', `/api/projects/${id}/ops/e1/revert`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { version: number; skipped: unknown[]; design: Design };
    expect(body.version).toBe(3);
    expect(body.skipped).toEqual([]);
    const { lockedTokens: _a, ...restored } = strip(body.design);
    const { lockedTokens: _b, ...original } = strip(v1);
    expect(JSON.stringify(restored).replace(/,"locked":\[[^\]]*\]/g, '')).toBe(JSON.stringify(original));
  });

  test('reverting an agent change locks nothing, so the agent can edit the same fields again; reverting a user edit still locks', async () => {
    const { id } = await create();
    await ops(id, 1, [{ op: 'set', id: 'n2', path: 'style.font-weight', value: '900' }, { op: 'setToken', name: 'accent', value: '#FF0000' }, { op: 'setRuns', id: 'n10', runs: [{ text: 'New source' }] }], 'agent');
    expect((await json('POST', `/api/projects/${id}/ops/e1/revert`)).status).toBe(200);
    const d = await getDesign(id);
    const node = (nid: string) => JSON.stringify(d).includes(`"id":"${nid}"`) && (d.pages[0]!.root.children!.find((n) => n.id === nid) as { locked?: string[] });
    expect(node('n2')).not.toHaveProperty('locked');
    expect(node('n10')).not.toHaveProperty('locked');
    expect(d.lockedTokens ?? []).toEqual([]);
    const again = await ops(id, 3, [{ op: 'set', id: 'n2', path: 'style.font-weight', value: '800' }], 'agent');
    expect(((await again.json()) as { applied: unknown[]; skipped: unknown[] })).toMatchObject({ applied: [expect.anything()], skipped: [] });

    await ops(id, 4, [{ op: 'set', id: 'n2', path: 'style.color', value: '$accent' }]);
    expect((await json('POST', `/api/projects/${id}/ops/e3/revert`)).status).toBe(200);
    const after = (await getDesign(id)).pages[0]!.root.children!.find((n) => n.id === 'n2') as { locked?: string[] };
    expect(after.locked).toContain('style.color');
  });

  test('revert after a later user edit to the same field -> that op skipped conflict, others applied', async () => {
    const { id } = await create();
    await ops(id, 1, [{ op: 'set', id: 'n2', path: 'style.color', value: '$accent' }, { op: 'set', id: 'n2', path: 'name', value: 'AI title' }], 'agent');
    await ops(id, 2, [{ op: 'set', id: 'n2', path: 'style.color', value: '$ink' }]);
    const res = await json('POST', `/api/projects/${id}/ops/e1/revert`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { version: number; applied: unknown[]; skipped: { reason: string }[]; design: Design };
    expect(body.skipped.map((s) => s.reason)).toEqual(['conflict']);
    expect(body.applied).toHaveLength(1);
    const n2 = body.design.pages[0]!.root.children![0] as { name?: string; style?: Record<string, string> };
    expect(n2.name).toBe('Headline');
    expect(n2.style?.color).toBe('$ink');
  });

  test('revert of an unknown entry -> 404', async () => {
    const { id } = await create();
    expect((await json('POST', `/api/projects/${id}/ops/e9/revert`)).status).toBe(404);
  });

  test('undo with empty stack -> 409 nothing_to_undo', async () => {
    const { id } = await create();
    const res = await json('POST', `/api/projects/${id}/undo`);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'nothing_to_undo' });
    expect(await (await json('POST', `/api/projects/${id}/redo`)).json()).toEqual({ error: 'nothing_to_redo' });
  });

  test('undo, redo, versions and restore', async () => {
    const { id } = await create();
    await ops(id, 1, [{ op: 'set', id: 'n2', path: 'style.font-size', value: '96px' }]);
    const u = (await (await json('POST', `/api/projects/${id}/undo`)).json()) as { meta: ProjectMeta; design: Design };
    expect(u.meta.head).toBe(1);
    expect(u.design.version).toBe(1);
    const r = (await (await json('POST', `/api/projects/${id}/redo`)).json()) as { meta: ProjectMeta };
    expect(r.meta.head).toBe(2);
    const versions = (await (await app.request(`/api/projects/${id}/versions`)).json()) as { version: number }[];
    expect(versions.map((v) => v.version)).toEqual([1, 2]);
    const restored = await json('POST', `/api/projects/${id}/versions/1/restore`);
    expect(restored.status).toBe(200);
    expect(((await restored.json()) as { meta: ProjectMeta }).meta.head).toBe(3);
    expect((await json('POST', `/api/projects/${id}/versions/9/restore`)).status).toBe(404);
  });

  test('a batch sent again after a lost answer is saved once', async () => {
    const { id } = await create();
    const batch = { baseVersion: 1, author: 'user', batchId: 'batch-0001', ops: [{ op: 'set', id: 'n2', path: 'style.color', value: '$ink' }] };
    expect((await json('POST', `/api/projects/${id}/ops`, batch)).status).toBe(200);
    const again = await json('POST', `/api/projects/${id}/ops`, batch);
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ repeated: true, version: 2, meta: { head: 2, latest: 2 } });
  });

  test('an undo that names its version takes one step, also when it is sent twice', async () => {
    const { id } = await create();
    for (const [v, value] of [[1, '$ink'], [2, '$accent']] as const) await ops(id, v, [{ op: 'set', id: 'n2', path: 'style.color', value }]);
    expect((await json('POST', `/api/projects/${id}/undo`, { from: 3 })).status).toBe(200);
    const again = await json('POST', `/api/projects/${id}/undo`, { from: 3 });
    expect(again.status).toBe(409);
    expect(await again.json()).toMatchObject({ error: 'stale', meta: { head: 2 } });
    expect((await json('POST', `/api/projects/${id}/undo`, { from: 'x' })).status).toBe(400);
  });

  test('a redo that names its version takes one step, also when it is sent twice', async () => {
    const { id } = await create();
    for (const [v, value] of [[1, '$ink'], [2, '$accent']] as const) await ops(id, v, [{ op: 'set', id: 'n2', path: 'style.color', value }]);
    for (const from of [3, 2]) await json('POST', `/api/projects/${id}/undo`, { from });
    const res = await json('POST', `/api/projects/${id}/redo`, { from: 1 });
    expect(await res.json()).toMatchObject({ meta: { head: 2, redo: [3] } });
    const again = await json('POST', `/api/projects/${id}/redo`, { from: 1 });
    expect(again.status).toBe(409);
    expect(await again.json()).toMatchObject({ error: 'stale', meta: { head: 2 }, latest: { version: 2 } });
    expect(await getDesign(id)).toMatchObject({ version: 2 });
  });

  test('GET /files/brand.json -> 403; GET /files/../.env -> 400', async () => {
    await writeFile(join(root, 'brand.json'), '{}');
    expect((await app.request('/files/brand.json')).status).toBe(403);
    expect((await app.request('/files/fonts/..%2f..%2f.env')).status).toBe(400);
    expect((await app.request('/files/..%2f.env')).status).toBe(400);
    expect((await app.request('/files/../.env')).status).not.toBe(200);
  });

  test('GET /files serves fonts and project assets only', async () => {
    await mkdir(join(root, 'fonts', 'outfit'), { recursive: true });
    await writeFile(join(root, 'fonts', 'outfit', 'outfit-latin-400-normal.woff2'), 'font');
    const res = await app.request('/files/fonts/outfit/outfit-latin-400-normal.woff2');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('font/woff2');
    expect(await res.text()).toBe('font');
    expect((await app.request('/files/fonts/outfit/missing.woff2')).status).toBe(404);
    const { id } = await create();
    expect((await app.request(`/files/projects/${id}/design.json`)).status).toBe(403);
    expect((await app.request(`/files/projects/${id}/ops.jsonl`)).status).toBe(403);
  });

  test('POST /api/projects with an invalid seeded design -> 400 listing issues', async () => {
    const bad = structuredClone(sampleJson) as unknown as Design;
    bad.motion = 'fade' as unknown as null;
    const res = await json('POST', '/api/projects', { name: 'Bad', format: 'carousel', design: bad });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string; issues: { message: string }[] };
    expect(body.error).toBe('invalid');
    expect(body.issues.length).toBeGreaterThan(0);
  });

  test('invalid bodies -> 400; unknown project -> 404; bad id -> 400', async () => {
    expect((await json('POST', '/api/projects', { name: '' })).status).toBe(400);
    expect((await app.request('/api/projects', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{nope' })).status).toBe(400);
    expect((await app.request('/api/projects/nope-123456')).status).toBe(404);
    expect((await app.request('/api/projects/BAD_ID')).status).toBe(400);
    const { id } = await create();
    expect((await json('POST', `/api/projects/${id}/ops`, { baseVersion: 1 })).status).toBe(400);
  });

  test('GET /api/brand returns the loaded brand kit', async () => {
    const res = await app.request('/api/brand');
    expect(res.status).toBe(200);
    expect(((await res.json()) as { themes: Record<string, Record<string, string>> }).themes['night']!['accent2-dark']).toBe('#4438A4');
  });

  test('block data that fails its block schema is rejected (validateBlockData wired by default)', async () => {
    const design = structuredClone(sampleJson) as unknown as Design;
    design.pages[0]!.root.children!.push({ id: 'n30', type: 'block', block: 'bigStat', design: 'plain', data: { value: '38%', label: 'x', icon: null } });
    design.nextId = 31;
    const { id } = await create({ name: 'Blocks', format: 'carousel', design });
    const res = await ops(id, 1, [{ op: 'set', id: 'n30', path: 'data.value', value: '123456789' }]);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { skipped: { reason: string; message: string }[] };
    expect(body.skipped[0]!.reason).toBe('invalid');
    expect(JSON.stringify(body.skipped[0])).toContain('value: ');
  });
});

describe('rename, copy and bin', () => {
  test('rename, copy, bin and back', async () => {
    const { id } = await create();
    expect(await (await json('PATCH', `/api/projects/${id}`, { name: '  Better ' })).json()).toMatchObject({ id, name: 'Better' });
    const res = await json('POST', `/api/projects/${id}/copy`);
    expect(res.status).toBe(201);
    const copy = (await res.json()) as ProjectMeta;
    expect(copy.name).toBe('Better (copy)');
    expect(strip(await getDesign(copy.id))).toEqual(strip(await getDesign(id)));
    expect((await json('DELETE', `/api/projects/${copy.id}`)).status).toBe(200);
    const ids = async () => ((await (await app.request('/api/projects')).json()) as { id: string }[]).map((w) => w.id).sort();
    expect(await ids()).toEqual([id]);
    expect((await json('POST', `/api/projects/${copy.id}/unbin`)).status).toBe(200);
    expect(await ids()).toEqual([id, copy.id].sort());
  });
  test('a long name leaves room for "(copy)"; bad names and unknown posts are refused', async () => {
    const { id } = await create({ name: 'x'.repeat(80), format: 'single' });
    expect(((await (await json('POST', `/api/projects/${id}/copy`)).json()) as ProjectMeta).name).toHaveLength(80);
    for (const name of ['', '  ', 'x'.repeat(81), 5]) expect((await json('PATCH', `/api/projects/${id}`, { name })).status).toBe(400);
    expect((await json('PATCH', '/api/projects/nothing-abc123', { name: 'A' })).status).toBe(404);
    expect((await json('DELETE', '/api/projects/nothing-abc123')).status).toBe(404);
  });
});
