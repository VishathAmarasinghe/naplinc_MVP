import { existsSync } from 'node:fs';
import { readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { FileStore } from './fileStore.ts';
import { NotFoundError, PathError } from './storage.ts';
import { design, tempWorkspace } from './testkit.ts';

let ws: Awaited<ReturnType<typeof tempWorkspace>>;
let store: FileStore;
beforeEach(async () => {
  ws = await tempWorkspace();
  store = new FileStore(ws.root);
});
afterEach(() => ws.cleanup());

const titled = (text: string) => {
  const d = design();
  (d.pages[0]!.root.children![0] as { runs: { text: string }[] }).runs = [{ text }];
  return d;
};

describe('FileStore', () => {
  test('create, load, save twice: versions 1..3 exist, head 3', async () => {
    const meta = await store.createProject({ name: 'My First Post!', design: design() });
    expect(meta.id).toMatch(/^my-first-post-[a-z0-9]{6}$/);
    expect(meta).toMatchObject({ name: 'My First Post!', head: 1, latest: 1, undo: [], redo: [] });
    await store.saveVersion(meta.id, titled('two'), { author: 'user' });
    const m3 = await store.saveVersion(meta.id, titled('three'), { author: 'agent', label: 'AI edit' });
    expect(m3).toMatchObject({ head: 3, latest: 3, undo: [1, 2], redo: [] });
    const files = (await readdir(join(ws.root, 'projects', meta.id, 'versions'))).filter((f) => /^\d{4}\.json$/.test(f)).sort();
    expect(files).toEqual(['0001.json', '0002.json', '0003.json']);
    const d = await store.loadDesign(meta.id);
    expect(d.version).toBe(3);
    expect(JSON.stringify(d)).toContain('three');
    expect(existsSync(join(ws.root, 'projects', meta.id, 'design.json'))).toBe(true);
    expect(await store.listVersions(meta.id)).toEqual([
      expect.objectContaining({ version: 1, author: 'user' }),
      expect.objectContaining({ version: 2, author: 'user' }),
      expect.objectContaining({ version: 3, author: 'agent', label: 'AI edit' }),
    ]);
    expect((await store.listProjects()).map((p) => p.id)).toEqual([meta.id]);
  });

  test('undo then redo returns to the same design', async () => {
    const { id } = await store.createProject({ name: 'p', design: design() });
    await store.saveVersion(id, titled('two'), { author: 'user' });
    const u = await store.undo(id);
    expect(u!.meta).toMatchObject({ head: 1, latest: 2, undo: [], redo: [2] });
    expect(u!.design.version).toBe(1);
    expect((await store.loadDesign(id)).version).toBe(1);
    const r = await store.redo(id);
    expect(r!.meta).toMatchObject({ head: 2, undo: [1], redo: [] });
    expect(JSON.stringify(r!.design)).toContain('two');
    expect(await store.redo(id)).toBeNull();
  });

  test('undo with nothing to undo returns null', async () => {
    const { id } = await store.createProject({ name: 'p', design: design() });
    expect(await store.undo(id)).toBeNull();
  });

  test('undo, new edit, redo is null and the undone version is still in listVersions', async () => {
    const { id } = await store.createProject({ name: 'p', design: design() });
    await store.saveVersion(id, titled('two'), { author: 'user' });
    await store.undo(id);
    const m = await store.saveVersion(id, titled('three'), { author: 'user' });
    expect(m).toMatchObject({ head: 3, latest: 3, undo: [1], redo: [] });
    expect(await store.redo(id)).toBeNull();
    expect((await store.listVersions(id)).map((v) => v.version)).toEqual([1, 2, 3]);
    expect(JSON.stringify(await store.loadVersion(id, 2))).toContain('two');
  });

  test('restoreVersion(1) creates version latest+1 equal to v1 except version', async () => {
    const { id } = await store.createProject({ name: 'p', design: design() });
    await store.saveVersion(id, titled('two'), { author: 'user' });
    const r = await store.restoreVersion(id, 1);
    expect(r.meta.head).toBe(3);
    expect({ ...r.design, version: 0 }).toEqual({ ...(await store.loadVersion(id, 1)), version: 0 });
    expect((await store.listVersions(id))[2]).toMatchObject({ version: 3, author: 'user', label: 'Restored version 1' });
  });

  test('head pointing at a missing version falls back to highest existing', async () => {
    const { id } = await store.createProject({ name: 'p', design: design() });
    await store.saveVersion(id, titled('two'), { author: 'user' });
    await store.saveVersion(id, titled('three'), { author: 'user' });
    await rm(join(ws.root, 'projects', id, 'versions', '0003.json'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const d = await store.loadDesign(id);
    expect(d.version).toBe(2);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  test('a crash after writing a version but before project.json keeps the old head', async () => {
    const { id } = await store.createProject({ name: 'p', design: design() });
    // Simulate a save killed after the version and design.json were written but before project.json.
    const orphan = { ...titled('orphan'), version: 2 };
    await writeFile(join(ws.root, 'projects', id, 'versions', '0002.json'), JSON.stringify(orphan));
    await writeFile(join(ws.root, 'projects', id, 'design.json'), JSON.stringify(orphan));
    const d = await store.loadDesign(id);
    expect(d.version).toBe(1);
    expect(JSON.stringify(d)).toContain('Hello');
    const m = await store.saveVersion(id, titled('next'), { author: 'user' });
    expect(m.head).toBe(2);
    expect(JSON.stringify(await store.loadVersion(id, 2))).toContain('next');
    expect((await store.listVersions(id)).map((v) => v.version)).toEqual([1, 2]);
  });

  test('no temp files are left after writes', async () => {
    const { id } = await store.createProject({ name: 'p', design: design() });
    await store.saveVersion(id, titled('two'), { author: 'user' });
    const all = [...await readdir(join(ws.root, 'projects', id)), ...await readdir(join(ws.root, 'projects', id, 'versions'))];
    expect(all.filter((f) => f.includes('.tmp-'))).toEqual([]);
  });

  test('project id with ../ is rejected; writeProjectFile("../x") throws PathError', async () => {
    await expect(store.getProject('../../etc')).rejects.toBeInstanceOf(PathError);
    await expect(store.loadDesign('Bad_ID')).rejects.toBeInstanceOf(PathError);
    const { id } = await store.createProject({ name: 'p', design: design() });
    await expect(store.writeProjectFile(id, '../x', 'nope')).rejects.toBeInstanceOf(PathError);
    await expect(store.readProjectFile(id, '../../brand.json')).rejects.toBeInstanceOf(PathError);
    expect(() => store.resolveFile('../outside')).toThrow(PathError);
    expect(() => store.resolveFile('/etc/passwd')).toThrow(PathError);
    expect(store.resolveFile('fonts/a.woff2')).toBe(join(ws.root, 'fonts', 'a.woff2'));
  });

  test('unknown project is NotFoundError', async () => {
    await expect(store.getProject('nope-123456')).rejects.toBeInstanceOf(NotFoundError);
  });

  test('project files, lines and workspace files', async () => {
    const { id } = await store.createProject({ name: 'p', design: design() });
    await store.writeProjectFile(id, 'source/notes.md', 'hello');
    expect((await store.readProjectFile(id, 'source/notes.md'))!.toString()).toBe('hello');
    expect(await store.readProjectFile(id, 'source/none.md')).toBeNull();
    await store.appendProjectLine(id, 'runs/r1/trace.jsonl', { a: 1 });
    await store.appendProjectLine(id, 'runs/r1/trace.jsonl', { a: 2 });
    expect((await store.readProjectFile(id, 'runs/r1/trace.jsonl'))!.toString()).toBe('{"a":1}\n{"a":2}\n');
    await writeFile(join(ws.root, 'brand.json'), '{}');
    expect((await store.readWorkspaceFile('brand.json'))!.toString()).toBe('{}');
    expect(await store.readWorkspaceFile('missing.json')).toBeNull();
  });

  test('assets saved at the same time each get their own id; a generated one keeps its prompt and alt (vb4 P3.3)', async () => {
    const { id } = await store.createProject({ name: 'p', design: design() });
    const file = { original: Buffer.from('o'), preview: Buffer.from('p'), ext: 'png' as const };
    const meta = { mime: 'image/png', width: 4, height: 2, brightness: 0.5 };
    await Promise.all([store.saveAsset(id, file, meta), store.saveAsset(id, file, { ...meta, rights: 'generated', prompt: 'a key', alt: 'A key' })]);
    const saved = await store.listAssets(id);
    expect(Object.keys(saved)).toEqual(['a1', 'a2']);
    expect(saved['a1']).not.toHaveProperty('rights');
    expect(saved['a2']).toMatchObject({ rights: 'generated', prompt: 'a key', alt: 'A key' });
  });

  test('saveAsset assigns a1, a2 and writes a1.<ext> and a1.preview.<ext> plus assets/meta.json', async () => {
    const { id } = await store.createProject({ name: 'p', design: design() });
    const meta = { mime: 'image/jpeg', width: 400, height: 200, brightness: 0.5 };
    const a1 = await store.saveAsset(id, { original: Buffer.from('orig'), preview: Buffer.from('prev'), ext: 'jpg' }, meta);
    const a2 = await store.saveAsset(id, { original: Buffer.from('o2'), preview: Buffer.from('p2'), ext: 'png' }, { ...meta, mime: 'image/png' });
    expect(a1).toMatchObject({ id: 'a1', file: 'a1.jpg', preview: 'a1.preview.jpg', mime: 'image/jpeg', width: 400, height: 200, brightness: 0.5 });
    expect(a2).toMatchObject({ id: 'a2', file: 'a2.png', preview: 'a2.preview.png' });
    const dir = join(ws.root, 'projects', id, 'assets');
    expect((await readdir(dir)).sort()).toEqual(['a1.jpg', 'a1.preview.jpg', 'a2.png', 'a2.preview.png', 'meta.json']);
    expect(Object.keys(await store.listAssets(id))).toEqual(['a1', 'a2']);
  });
});

describe('rename, copy and bin', () => {
  test('a new name changes the name alone', async () => {
    const meta = await store.createProject({ name: 'Old', design: design() });
    const m = await store.renameProject(meta.id, 'New');
    expect(m).toMatchObject({ id: meta.id, name: 'New', head: 1, latest: 1 });
    expect((await store.getProject(meta.id)).name).toBe('New');
  });

  test('a copy has the design as it is now, its own history, and does not change with the first', async () => {
    const meta = await store.createProject({ name: 'First', design: design() });
    await store.saveVersion(meta.id, titled('two'), { author: 'user' });
    const copy = await store.copyProject(meta.id, 'Second');
    expect(copy.id).not.toBe(meta.id);
    expect(copy).toMatchObject({ name: 'Second', head: 1, undo: [], redo: [] });
    await store.saveVersion(meta.id, titled('three'), { author: 'user' });
    expect(JSON.stringify(await store.loadDesign(copy.id))).toContain('two');
    await store.saveVersion(copy.id, titled('four'), { author: 'user' });
    expect(JSON.stringify(await store.loadDesign(meta.id))).toContain('three');
  });

  test('the bin: out of the lists, back again, and gone for good only when old enough', async () => {
    const [a, b, c] = await Promise.all(['A', 'B', 'C'].map((name) => store.createProject({ name, design: design() })));
    await store.binProject(a!.id, true);
    const when = (await store.binProject(b!.id, true)).deletedAt;
    expect((await store.listProjects()).map((p) => p.id)).toEqual([c!.id]);
    expect((await store.listProjects({ bin: true })).map((p) => p.id).sort()).toEqual([a!.id, b!.id].sort());
    // Once more does not start its days again.
    expect((await store.binProject(b!.id, true)).deletedAt).toBe(when);
    expect((await store.binProject(a!.id, false)).deletedAt).toBeUndefined();
    expect(await store.emptyBin(new Date(Date.now() - 60_000))).toEqual([]);
    expect(existsSync(join(ws.root, 'projects', b!.id))).toBe(true);
    expect(await store.emptyBin(new Date(Date.now() + 60_000))).toEqual([b!.id]);
    expect(existsSync(join(ws.root, 'projects', b!.id))).toBe(false);
    expect((await store.listProjects()).map((p) => p.id).sort()).toEqual([a!.id, c!.id].sort());
  });
});
