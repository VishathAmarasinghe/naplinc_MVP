import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { apply } from '@vb/ops';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { loadBrand, newDesign, type Design, type OpBatch, type ProjectMeta } from '@vb/schema';
import { closeProject } from '../editor/store.ts';
import { initialProjectState, useProject } from './projectStore.ts';

const brand = loadBrand(brandJson);
const ID = 'post-abc123';
const start = (): Design => {
  const d = newDesign(brand, 'single');
  d.pages[0]!.root.children = [{ id: 'n2', tag: 'h1', runs: [{ text: 'Hello' }] }, { id: 'n3', tag: 'p', runs: [{ text: 'World' }] }];
  d.nextId = 4;
  return d;
};

/** A small server: it keeps the versions the way the real one does. */
let versions: Map<number, Design>;
let meta: ProjectMeta;
let sent: OpBatch[];
/** Answers instead of the server, once per entry. */
let instead: Response[];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const now = () => ({ meta: structuredClone(meta), design: versions.get(meta.head)! });
/** A change made by somebody else. */
function elsewhere(color: string) {
  const design = structuredClone(versions.get(meta.head)!);
  (design.pages[0]!.root.children![1] as { style?: Record<string, string> }).style = { color };
  save(design);
}
function save(design: Design) {
  const version = meta.latest + 1;
  versions.set(version, { ...design, version });
  meta = { ...meta, head: version, latest: version, undo: [...meta.undo, meta.head], redo: [] };
}

beforeEach(async () => {
  versions = new Map([[1, start()]]);
  meta = { id: ID, name: 'Post', createdAt: '2026-12-18T00:00:00.000Z', head: 1, latest: 1, undo: [], redo: [] };
  sent = [];
  instead = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    await new Promise((r) => setTimeout(r, 2));
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (init?.method === 'GET' && url === `/api/projects/${ID}`) return json({ ...now(), assets: {} });
    if (url === `/api/projects/${ID}/ops`) {
      sent.push(body);
      const other = instead.shift();
      if (other) return other;
      if (body.baseVersion !== meta.head) return json({ error: 'stale', latest: now().design, meta }, 409);
      const out = apply(now().design, body.ops, { author: 'user' });
      save(out.design);
      return json({ version: meta.head, applied: out.applied, skipped: [], entryId: `e${meta.head}`, ...now() });
    }
    if (url === `/api/projects/${ID}/undo`) {
      const to = meta.undo.at(-1)!;
      meta = { ...meta, head: to, undo: meta.undo.slice(0, -1), redo: [...meta.redo, meta.head] };
      return json(now());
    }
    return json({ error: 'not_found', message: 'not found' }, 404);
  });
  useProject.setState({ ...initialProjectState(), brand });
  await useProject.getState().load(ID);
});
afterEach(() => { closeProject(); vi.unstubAllGlobals(); });

const color = (value: string, id = 'n2') => ({ op: 'set' as const, id, path: 'style.color', value });
const styleOf = (i: number) => (useProject.getState().design!.pages[0]!.root.children![i] as { style?: Record<string, string> }).style;

describe('useProject', () => {
  test('load opens the project on its first page', () => {
    expect(useProject.getState()).toMatchObject({ meta: { id: ID, head: 1 }, currentPageId: 'p1', selection: null });
  });

  test('an edit shows at once and resolves with the result when it is saved', async () => {
    const saving = useProject.getState().applyOps([color('$accent')], 'Colour');
    expect(styleOf(0)).toEqual({ color: '$accent' });
    expect(await saving).toMatchObject({ version: 2, skipped: [], entryId: 'e2' });
    expect(useProject.getState().meta).toMatchObject({ head: 2, undo: [1], redo: [] });
    expect(sent[0]).toMatchObject({ baseVersion: 1, author: 'user', label: 'Colour', ops: [color('$accent')] });
  });

  test('edits made at the same time go one after another, each on the version before it', async () => {
    await Promise.all([useProject.getState().applyOps([color('$accent')]), useProject.getState().applyOps([color('$ink')])]);
    expect(sent.map((b) => b.baseVersion)).toEqual([1, 2]);
    expect(useProject.getState().meta!.head).toBe(3);
    expect(styleOf(0)).toEqual({ color: '$ink' });
  });

  test('when the design was changed elsewhere, the edit goes on top of the newest version and nothing is lost', async () => {
    elsewhere('$accent2');
    expect(await useProject.getState().applyOps([color('$accent')])).not.toBeNull();
    expect([styleOf(0), styleOf(1)]).toEqual([{ color: '$accent' }, { color: '$accent2' }]);
    expect(useProject.getState().meta!.head).toBe(3);
  });

  test('a refused edit is taken back and says why; the next saved one clears it', async () => {
    instead.push(json({ error: 'invalid', skipped: [{ op: color('$accent'), reason: 'missing', message: 'that part is gone' }] }, 400));
    expect(await useProject.getState().applyOps([color('$accent')])).toBeNull();
    expect(useProject.getState().lastError).toContain('that part is gone');
    expect(useProject.getState().toast).toContain('that part is gone');
    expect(styleOf(0)).toBeUndefined();
    await useProject.getState().applyOps([color('$ink')]);
    expect(useProject.getState().lastError).toBeNull();
  });

  test('an edit of a part that is not there is refused without the server', async () => {
    expect(await useProject.getState().applyOps([{ op: 'delete', id: 'n9' }])).toBeNull();
    expect(useProject.getState().lastError).toContain('n9');
    expect(sent).toEqual([]);
  });

  test('reloadDesign keeps a selection that still exists, and drops one that does not', async () => {
    useProject.getState().select({ nodeId: 'n2' });
    elsewhere('$accent');
    await useProject.getState().reloadDesign();
    expect(useProject.getState()).toMatchObject({ meta: { head: 2 }, selection: { nodeId: 'n2' } });
    const gone = structuredClone(now().design);
    gone.pages[0]!.root.children!.shift();
    save(gone);
    await useProject.getState().reloadDesign();
    expect(useProject.getState().selection).toBeNull();
  });

  test('undo goes back; with nothing to undo it is quiet', async () => {
    await useProject.getState().applyOps([color('$accent')]);
    await useProject.getState().undo();
    expect(styleOf(0)).toBeUndefined();
    expect(useProject.getState().meta).toMatchObject({ head: 1, redo: [2] });
    await useProject.getState().undo();
    expect(useProject.getState().toast).toBeNull();
  });

  test('a part, one item of it, and the page itself can be selected', () => {
    const { select } = useProject.getState();
    select({ nodeId: 'n2', itemId: 'i1' });
    expect(useProject.getState().selection).toEqual({ nodeId: 'n2', itemId: 'i1' });
    select({ nodeId: 'n2' });
    expect(useProject.getState().selection).toEqual({ nodeId: 'n2' });
    select({ nodeId: useProject.getState().design!.pages[0]!.root.id });
    expect(useProject.getState().selection).toBeNull();
  });

  test('goHome closes the project', async () => {
    await useProject.getState().goHome();
    expect(useProject.getState()).toMatchObject({ meta: null, design: null, selection: null });
  });
});
