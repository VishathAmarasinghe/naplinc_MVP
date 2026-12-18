import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { loadBrand, newDesign, type Design, type ProjectMeta } from '@vb/schema';
import { initialProjectState, useProject } from './projectStore.ts';

const brand = loadBrand(brandJson);
const meta: ProjectMeta = { id: 'post-abc123', name: 'Post', createdAt: '2026-12-18T00:00:00.000Z', head: 1, latest: 1, undo: [], redo: [] };
const v1 = (): Design => {
  const d = newDesign(brand, 'single');
  d.pages[0]!.root.children = [{ id: 'n2', tag: 'h1', runs: [{ text: 'Hello' }] }];
  d.nextId = 3;
  return d;
};
const at = (version: number, color: string): Design => {
  const d = v1();
  d.version = version;
  (d.pages[0]!.root.children![0] as { style?: Record<string, string> }).style = { color };
  return d;
};

type Route = { status: number; body: unknown };
let routes: Record<string, Route>;
let calls: { method: string; url: string; body: unknown }[];

beforeEach(() => {
  routes = {};
  calls = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const r = routes[`${method} ${url}`];
    if (!r) return new Response(JSON.stringify({ error: 'not_found' }), { status: 404 });
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'content-type': 'application/json' } });
  });
  useProject.setState({ ...initialProjectState(), meta, design: v1(), assets: {}, brand, currentPageId: 'p1' });
});
afterEach(() => vi.unstubAllGlobals());

describe('useProject', () => {
  test('reloadDesign keeps the page and a selection that still exists, and drops one that does not', async () => {
    routes[`GET /api/projects/${meta.id}`] = { status: 200, body: { meta: { ...meta, head: 2, latest: 2 }, design: at(2, '#ff0000'), assets: {} } };
    useProject.setState({ selection: { nodeId: 'n2' } });
    await useProject.getState().reloadDesign();
    expect(useProject.getState()).toMatchObject({ currentPageId: 'p1', selection: { nodeId: 'n2' }, meta: { head: 2 } });
    expect(useProject.getState().design!.version).toBe(2);
    useProject.setState({ selection: { nodeId: 'n404' } });
    await useProject.getState().reloadDesign();
    expect(useProject.getState().selection).toBeNull();
  });

  test('applyOps on 409 swaps in latest design and sets toast', async () => {
    const latest = at(3, '$ink');
    routes['POST /api/projects/post-abc123/ops'] = { status: 409, body: { error: 'stale', latest } };
    routes['GET /api/projects/post-abc123'] = { status: 200, body: { meta: { ...meta, head: 3, latest: 3 }, design: latest, assets: {} } };
    const r = await useProject.getState().applyOps([{ op: 'set', id: 'n2', path: 'style.color', value: '$accent' }]);
    expect(r).toBeNull();
    const s = useProject.getState();
    expect(s.design).toEqual(latest);
    expect(s.toast).toBe('The design changed elsewhere; reloaded the latest version');
    expect(s.meta!.head).toBe(3);
  });

  test('batches sent at the same time go one after another, each on the version before it', async () => {
    const bases: number[] = [];
    vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init!.body)) as { baseVersion: number; ops: unknown[] };
      bases.push(body.baseVersion);
      await new Promise((r) => setTimeout(r, 5));
      const v = body.baseVersion + 1;
      return new Response(JSON.stringify({ version: v, applied: body.ops, skipped: [], entryId: `e${v}`, design: at(v, '$accent') }), { status: 200 });
    });
    const op = { op: 'set' as const, id: 'n2', path: 'style.color', value: '$accent' };
    const [a, b] = await Promise.all([useProject.getState().applyOps([op]), useProject.getState().applyOps([op])]);
    expect(bases).toEqual([1, 2]);
    expect([a?.version, b?.version]).toEqual([2, 3]);
    expect(useProject.getState().design!.version).toBe(3);
  });

  test('a batch still waiting when the project changes is dropped, not sent to the new project', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      urls.push(url);
      const body = JSON.parse(String(init!.body)) as { baseVersion: number; ops: unknown[] };
      await new Promise((r) => setTimeout(r, 5));
      const v = body.baseVersion + 1;
      return new Response(JSON.stringify({ version: v, applied: body.ops, skipped: [], entryId: `e${v}`, design: at(v, '$accent') }), { status: 200 });
    });
    const op = { op: 'set' as const, id: 'n2', path: 'style.color', value: '$accent' };
    const first = useProject.getState().applyOps([op]);
    const second = useProject.getState().applyOps([op]);
    await new Promise((r) => setTimeout(r, 1)); // the first is on the wire, the second waits
    useProject.setState({ meta: { ...meta, id: 'other-project' }, design: v1() });
    await first;
    expect(await second).toBeNull();
    expect(urls).toEqual(['/api/projects/post-abc123/ops']);
  });

  test('applyOps on 200 sets design and lastResult', async () => {
    const saved = at(2, '$accent');
    const result = { version: 2, applied: [{ op: 'set', id: 'n2', path: 'style.color', value: '$accent' }], skipped: [], entryId: 'e1' };
    routes['POST /api/projects/post-abc123/ops'] = { status: 200, body: { ...result, design: saved } };
    const r = await useProject.getState().applyOps([{ op: 'set', id: 'n2', path: 'style.color', value: '$accent' }], 'Colour');
    expect(r).toEqual(result);
    const s = useProject.getState();
    expect(s.design).toEqual(saved);
    expect(s.lastResult).toEqual(result);
    expect(s.meta).toMatchObject({ head: 2, latest: 2, undo: [1], redo: [] });
    expect(calls[0]!.body).toEqual({ baseVersion: 1, author: 'user', ops: result.applied, label: 'Colour' });
  });

  test('applyOps on 400 shows the first skipped message and keeps the design', async () => {
    routes['POST /api/projects/post-abc123/ops'] = {
      status: 400, body: { error: 'invalid', skipped: [{ op: {}, reason: 'missing', message: 'node n9 not found' }] },
    };
    const before = useProject.getState().design;
    expect(await useProject.getState().applyOps([{ op: 'delete', id: 'n9' }])).toBeNull();
    expect(useProject.getState().toast).toBe('node n9 not found');
    expect(useProject.getState().lastError).toBe('node n9 not found');
    expect(useProject.getState().design).toBe(before);
  });

  test('a successful batch clears the last error', async () => {
    useProject.setState({ lastError: 'old problem' });
    const saved = at(2, '$accent');
    routes['POST /api/projects/post-abc123/ops'] = { status: 200, body: { version: 2, applied: [], skipped: [], entryId: 'e1', design: saved } };
    await useProject.getState().applyOps([{ op: 'set', id: 'n2', path: 'style.color', value: '$accent' }]);
    expect(useProject.getState().lastError).toBeNull();
  });

  test('undo replaces meta and design; nothing to undo is quiet', async () => {
    routes['POST /api/projects/post-abc123/undo'] = { status: 200, body: { meta: { ...meta, head: 1, redo: [2] }, design: v1() } };
    useProject.setState({ meta: { ...meta, head: 2, latest: 2, undo: [1] }, design: at(2, '$ink') });
    await useProject.getState().undo();
    expect(useProject.getState().design!.version).toBe(1);
    expect(useProject.getState().meta!.redo).toEqual([2]);
    routes['POST /api/projects/post-abc123/redo'] = { status: 409, body: { error: 'nothing_to_redo' } };
    useProject.setState({ toast: null });
    await useProject.getState().redo();
    expect(useProject.getState().toast).toBeNull();
  });

  test('select and setPage', () => {
    useProject.getState().select({ nodeId: 'n2' });
    expect(useProject.getState().selection).toEqual({ nodeId: 'n2' });
    useProject.getState().setPage('p1');
    expect(useProject.getState().currentPageId).toBe('p1');
    expect(useProject.getState().selection).toBeNull();
  });
});
