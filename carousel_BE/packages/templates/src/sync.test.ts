import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { buildCatalog } from './build.ts';
import { templateLibrary } from './library.ts';
import { findSlides, findTemplates } from './search.ts';
import { startTemplateIndex, type TemplateIndex } from './service.ts';
import { syncIndex } from './sync.ts';
import { fakeEmbedder, fakeStudio, memoryStore, tempTemplates } from './testkit.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function setup(...slugs: string[]) {
  const t = await tempTemplates(...slugs);
  const store = memoryStore(), embedder = fakeEmbedder(), studio = fakeStudio();
  const run = async (over: { dryRun?: boolean; model?: string } = {}) => {
    if (over.model) embedder.model = over.model;
    const { catalog } = await buildCatalog(t.file, studio);
    const r = await syncIndex({ file: t.file, catalog, store, embedder, ...(over.dryRun ? { dryRun: true } : {}) });
    return { ...r, kinds: Object.fromEntries(r.actions.map((a) => [a.slug, a.kind])) };
  };
  return { ...t, store, embedder, studio, run };
}

describe('the index follows the status', () => {
  test('a published template gets a standard id, enters the index, and its info.json says so', async () => {
    const s = await setup('one');
    expect((await s.run()).kinds).toEqual({ one: 'add' });
    const info = await s.read('one');
    expect(info.id).toMatch(UUID);
    expect(info.index).toMatchObject({ state: 'indexed' });
    expect(s.store.templates()).toEqual([info.id]);
    // Each of its five slides has an entry of its own, found by what it is for.
    expect([...s.store.points.values()].filter((p) => p.payload.kind === 'slide').map((p) => [p.payload.template, p.payload.slide])).toEqual(['start', 'middle-step', 'middle-list', 'middle-quote', 'end'].map((id) => [info.id, id]));
  });

  test('a second run changes nothing: no embedding, no file written, no check repeated', async () => {
    const s = await setup('one');
    await s.run();
    const before = await readFile(join(s.root, 'one/info.json'), 'utf8');
    const shots = s.studio.shots;
    expect((await s.run()).kinds).toEqual({ one: 'same' });
    expect(s.embedder.calls).toHaveLength(1);
    expect(s.studio.shots).toBe(shots);
    expect(await readFile(join(s.root, 'one/info.json'), 'utf8')).toBe(before);
  });

  test.each(['removed', 'draft'])('%s takes it out, publishing again brings it back with the same id', async (status) => {
    const s = await setup('one', 'two');
    await s.run();
    const { id } = await s.read('one');
    await s.edit('one', (i) => { i.status = status; });
    expect((await s.run()).kinds).toEqual({ two: 'same', one: 'delete' });
    expect((await s.read('one')).index.state).toBe('not_indexed');
    await s.edit('one', (i) => { i.status = 'ready_to_publish'; });
    expect((await s.run()).kinds.one).toBe('add');
    expect(s.store.points.has(id)).toBe(true);
  });

  test('reindex embeds it again and sets itself back to ready_to_publish', async () => {
    const s = await setup('one');
    await s.run();
    await s.edit('one', (i) => { i.status = 'reindex'; });
    expect((await s.run()).kinds).toEqual({ one: 'replace' });
    expect(s.embedder.calls).toHaveLength(2);
    expect((await s.read('one')).status).toBe('ready_to_publish');
    expect(JSON.parse(await readFile(s.file, 'utf8')).templates[0].status).toBe('ready_to_publish');
    expect((await s.run()).kinds).toEqual({ one: 'same' });
  });

  test('new search texts are embedded again, other fields only updated', async () => {
    const s = await setup('one');
    await s.run();
    await s.edit('one', (i) => { i.metadata.colorFamily = ['blue']; });
    expect((await s.run()).kinds).toEqual({ one: 'update' });
    expect([...s.store.points.values()][0]!.payload.colorFamily).toEqual(['blue']);
    expect(s.embedder.calls).toHaveLength(1);
    await s.edit('one', (i) => { i.embed.feel = 'Loud, fast and full of energy, like a sports coach.'; });
    expect((await s.run()).kinds).toEqual({ one: 'replace' });
    expect((await s.run({ model: 'another' })).kinds).toEqual({ one: 'replace' });
  });

  test('a published template that breaks leaves the index until it is fixed; the others stay', async () => {
    const s = await setup('one', 'two');
    await s.run();
    const file = join(s.root, 'one/start.html');
    const good = await readFile(file, 'utf8');
    await writeFile(file, good.replace('color:var(--ink)', 'color:#112233'));
    expect((await s.run()).kinds).toEqual({ two: 'same', one: 'delete' });
    expect((await s.read('one')).index).toMatchObject({ state: 'failed', problems: [expect.stringContaining('fixed colour')] });
    await writeFile(file, good);
    expect((await s.run()).kinds.one).toBe('add');
    expect((await s.read('one')).index.problems).toBeUndefined();
  });

  test('a deleted folder and unreadable JSON leave the index too', async () => {
    const s = await setup('one', 'two', 'three');
    await s.run();
    await rm(join(s.root, 'one'), { recursive: true });
    await writeFile(join(s.root, 'two/info.json'), '{ "id": ');
    expect((await s.run()).kinds).toEqual({ three: 'same', one: 'delete', two: 'delete' });
  });
});

describe('nothing is lost by accident', () => {
  test('no readable template at all: the index is left alone', async () => {
    const s = await setup('one');
    await s.run();
    await rm(join(s.root, 'one'), { recursive: true });
    await expect(s.run()).rejects.toThrow('the index was left as it is');
    expect(s.store.templates().length).toBe(1);
  });

  test('a copied folder does not take the original\'s place', async () => {
    const s = await setup('one');
    await s.run();
    const { id } = await s.read('one');
    await cp(join(s.root, 'one'), join(s.root, 'a-copy'), { recursive: true });
    const { catalog } = await buildCatalog(s.file, s.studio);
    expect(catalog.templates.map((t) => [t.slug, t.id])).toEqual([['one', id]]);
    expect(catalog.broken).toEqual([{ slug: 'a-copy', problems: [expect.stringContaining('same id as "one"')] }]);
  });

  test('a refused embedding keeps the old entry, and the reindex wish stays', async () => {
    const s = await setup('one');
    await s.run();
    await s.edit('one', (i) => { i.status = 'reindex'; });
    s.embedder.fail = true;
    expect((await s.run()).errors).toEqual(['one: refused']);
    expect(s.store.templates().length).toBe(1);
    expect((await s.read('one')).status).toBe('reindex');
  });

  test('a dry run only lists', async () => {
    const s = await setup('one');
    expect((await s.run({ dryRun: true })).kinds).toEqual({ one: 'add' });
    expect(s.store.templates().length).toBe(0);
    expect((await s.read('one')).index).toBeUndefined();
  });
});

describe('find', () => {
  const query = { fits: 'Four tips in a row', style: 'Minimal line drawings', useCases: 'Career advice', feel: 'Calm and warm' };

  test('templates of one family give one result, the best', async () => {
    const s = await setup('one', 'two', 'three', 'four');
    for (const slug of ['one', 'two', 'three']) await s.edit(slug, (i) => { i.family = 'same-look'; });
    await s.run();
    const r = await findTemplates(query, { catalog: s.file, store: s.store, embedder: s.embedder });
    expect(r.found.map((f) => f.template.slug).sort()).toEqual(['four', expect.any(String)]);
  });

  test('single slides are found from any template, at most one of a family; a slide taken out of a template leaves the index', async () => {
    const s = await setup('one', 'two');
    await s.run();
    const deps = { catalog: s.file, store: s.store, embedder: s.embedder };
    expect((await findSlides('one numbered step', deps)).map((f) => [f.template.slug, f.slide.id])).toEqual([['one', 'start'], ['two', 'start']]);
    expect(s.embedder.calls.at(-1)).toEqual(['one numbered step']);
    await s.edit('one', (i) => { i.slides.middle = i.slides.middle.slice(0, 1); });
    expect((await s.run()).kinds).toEqual({ one: 'replace', two: 'same' });
    expect(s.store.points.size).toBe(2 + 3 + 5);
    await s.edit('one', (i) => { i.status = 'removed'; });
    await s.run();
    expect(s.store.points.size).toBe(1 + 5);
    s.store.down = true;
    await expect(findSlides('one numbered step', deps)).rejects.toThrow('Qdrant');
  });

  test('the library knows published templates only', async () => {
    const s = await setup('one', 'two');
    await s.edit('two', (i) => { i.status = 'draft'; });
    await s.run();
    const lib = templateLibrary(s.file, { find: async () => ({ ranked: true, found: [] }), findSlides: async () => [] });
    expect((await lib.list()).map((t) => t.slug)).toEqual(['one']);
    expect((await lib.load('one'))!.html.start).toContain('data-name="Headline"');
    expect(await lib.load('two')).toBeNull();
    expect(await lib.load('../one')).toBeNull();
    expect(await lib.preview('one', 'middle-step')).toBeInstanceOf(Buffer);
    expect(await lib.preview('one', '../../secret')).toBeNull();
  });

  test('without the index, every template that can work is offered, unranked', async () => {
    const s = await setup('one');
    await s.run();
    s.store.down = true;
    const deps = { catalog: s.file, store: s.store, embedder: s.embedder };
    expect(await findTemplates(query, deps)).toMatchObject({ ranked: false, found: [{ score: null, template: { slug: 'one' } }], problem: expect.stringContaining('Qdrant') });
    expect((await findTemplates({ ...query, needs: { slides: 20 } }, deps)).found).toEqual([]);
    expect((await findTemplates({ ...query, needs: { contentShape: 'data' } }, deps)).found).toEqual([]);
  });
});

describe('the service', () => {
  let index: TemplateIndex | undefined;
  afterEach(() => index?.close());

  test('saving a new status is enough', async () => {
    const s = await setup('one');
    index = startTemplateIndex({ catalog: s.file, qdrantUrl: '', collection: 'x', embeddingModel: 'fake', watch: true }, s.studio, { store: s.store, embedder: s.embedder, log: () => undefined });
    await vi.waitFor(() => expect(s.store.templates().length).toBe(1), 5000);
    await vi.waitFor(async () => expect((await s.read('one')).index?.state).toBe('indexed'), 5000);
    await s.edit('one', (i) => { i.status = 'removed'; });
    await vi.waitFor(() => expect(s.store.templates().length).toBe(0), 8000);
    await s.edit('one', (i) => { i.status = 'reindex'; });
    await vi.waitFor(async () => expect((await s.read('one')).status).toBe('ready_to_publish'), 8000);
    expect(s.store.templates().length).toBe(1);
  }, 25_000);

  test('Qdrant being down is reported, and the next sync repairs it', async () => {
    const s = await setup('one');
    s.store.down = true;
    index = startTemplateIndex({ catalog: s.file, qdrantUrl: '', collection: 'x', embeddingModel: 'fake', watch: false }, s.studio, { store: s.store, embedder: s.embedder, log: () => undefined });
    expect(await index.sync()).toMatchObject({ ok: false, errors: ['Qdrant does not answer'] });
    s.store.down = false;
    expect(await index.sync()).toMatchObject({ ok: true });
    expect(s.store.templates().length).toBe(1);
  });
});
