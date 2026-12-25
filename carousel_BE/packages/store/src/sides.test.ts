import { afterEach, beforeEach, expect, test } from 'vitest';
import { FileStore } from './fileStore.ts';
import { applyBatch } from './opsService.ts';
import type { Side } from './storage.ts';
import { design, tempWorkspace } from './testkit.ts';

/** The style sheet and the slide information belong to a version (docs/carousel-frontend-plan.md section 6, item 19). */

let ws: Awaited<ReturnType<typeof tempWorkspace>>;
let store: FileStore;
let id: string;
beforeEach(async () => {
  ws = await tempWorkspace();
  store = new FileStore(ws.root);
  id = (await store.createProject({ name: 'Sides', design: design() })).id;
});
afterEach(() => ws.cleanup());

const side = async (s: Side, version?: number, of = id) => (await store.readSide(of, s, version))?.toString() ?? null;
const save = (sides?: Partial<Record<Side, string>>) => store.saveVersion(id, design(), { author: 'user', ...(sides ? { sides } : {}) });

test('undo, redo and restore bring back what belonged to the version', async () => {
  await save({ styles: 'A', slides: '1' });  // 2
  await save();                              // 3
  await save({ styles: 'B' });               // 4
  await save({ slides: '2' });               // 5
  expect([await side('styles'), await side('slides')]).toEqual(['B', '2']);
  await store.undo(id);
  expect([await side('styles'), await side('slides')]).toEqual(['B', '1']);
  await store.undo(id);
  expect(await side('styles')).toBe('A');
  await store.redo(id);
  await store.redo(id);
  expect([await side('styles'), await side('slides')]).toEqual(['B', '2']);
  await store.restoreVersion(id, 3);         // 6
  expect([await side('styles'), await side('slides')]).toEqual(['A', '1']);
  await save();                              // 7 goes on from the restored one
  expect(await side('styles')).toBe('A');
  expect(await side('styles', 4)).toBe('B');
  await store.restoreVersion(id, 1);         // from before there was a sheet
  expect(await side('styles')).toBeNull();
});

test('a carousel from before versions had sides: its files are read, and stay with its old versions', async () => {
  await store.writeProjectFile(id, 'source/style.json', 'old');
  await store.writeProjectFile(id, 'source/slides.json', 'old slides');
  await save();                              // 2
  expect([await side('styles'), await side('slides')]).toEqual(['old', 'old slides']);
  await save({ styles: 'new' });             // 3
  expect([await side('styles'), await side('styles', 2), await side('slides')]).toEqual(['new', 'old', 'old slides']);
});

test('a copy starts with what the carousel has now, whatever its versions are called', async () => {
  await save({ styles: 'A' });
  await save({ styles: 'B', slides: '2' });
  await store.undo(id);
  const copy = await store.copyProject(id, 'Copy');
  expect([await side('styles', undefined, copy.id), await side('slides', undefined, copy.id)]).toEqual(['A', null]);
  await store.saveVersion(copy.id, design(), { author: 'user' });
  await store.saveVersion(copy.id, design(), { author: 'user' });
  expect(await side('styles', undefined, copy.id)).toBe('A');
});

test('a batch may change a side together with the design, and not when it is refused', async () => {
  const seen: number[] = [];
  const opts = { sides: ({ applied }: { applied: unknown[] }) => { seen.push(applied.length); return { slides: 'after' }; } };
  const batch = (path: string) => ({ baseVersion: 1, author: 'user' as const, ops: [{ op: 'set' as const, id: 'n2', path, value: 'Title' }] });
  expect((await applyBatch(store, id, batch('nonsense'), opts)).status).toBe(400);
  expect((await applyBatch(store, id, batch('name'), opts)).status).toBe(200);
  expect([seen, await side('slides')]).toEqual([[1], 'after']);
});

test('the text of the post is part of a version too, also in a carousel from before it was', async () => {
  await store.writeProjectFile(id, 'source/post.txt', 'first');
  await save({ styles: 'A' });               // 2
  // As versions were written before the post belonged to them.
  await store.writeProjectFile(id, 'versions/0002.meta.json', JSON.stringify({ version: 2, at: '', author: 'user', sides: { styles: 2, slides: 0 } }));
  expect(await side('post')).toBe('first');
  await save({ post: 'second' });            // 3
  await save();                              // 4
  expect([await side('post'), await side('styles')]).toEqual(['second', 'A']);
  await store.undo(id);
  await store.undo(id);
  expect(await side('post')).toBe('first');
  await store.redo(id);
  expect(await side('post', undefined, (await store.copyProject(id, 'Copy')).id)).toBe('second');
});
