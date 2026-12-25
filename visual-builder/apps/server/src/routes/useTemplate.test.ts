import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { walkNodes, type Design, type PostTemplateCard } from '@vb/schema';
import { templateShelf } from '@vb/templates';
import { fakeMeasurer } from '../../../../packages/agent/test/fakeMeasurer.ts';
import { cleanDesign, testEnv, type TestEnv } from '../../../../packages/agent/test/helpers.ts';
import { createApp } from '../app.ts';

const shelf = templateShelf(fileURLToPath(new URL('../../../../templates/catalog.json', import.meta.url)));
let env: TestEnv;
beforeAll(async () => { env = await testEnv({ design: cleanDesign(), responses: [], measurer: fakeMeasurer() }); });
afterAll(() => env.cleanup());

const appWith = (rank?: (text: string) => Promise<string[]>) =>
  createApp({ store: env.rt.store, brand: env.rt.brand, runtime: env.rt, shelf, ...(rank ? { templates: { rank } as never } : {}) });
const post = (app: ReturnType<typeof appWith>, path: string, body: unknown) => app.request(`/api/templates/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('the gallery lists every published template, and each has a picture', async () => {
  const app = appWith();
  const list = await (await app.request('/api/templates/gallery')).json() as PostTemplateCard[];
  expect(list).toHaveLength((await shelf.list()).length);
  // A chart follows its numbers; a drawing of amounts does not, and the note says which it is.
  expect(list.find((t) => t.slug === 'ranked-bars-report')!.watchOut.join()).toContain('the drawing follows them');
  const live = new Set((await shelf.list()).filter((t) => t.layouts[0]!.live).map((t) => t.slug));
  expect(live.size).toBe(6);
  for (const t of list) if (!live.has(t.slug)) expect(t.watchOut.join(), t.slug).not.toContain('follows them');
  const res = await app.request(list[0]!.picture);
  expect(res.headers.get('content-type')).toBe('image/jpeg');
  expect(Buffer.from(await res.arrayBuffer()).subarray(0, 2).toString('hex')).toBe('ffd8');
  expect((await app.request('/api/templates/nothing/picture')).status).toBe(404);
});

test('a new post holds the sample words, the template colours and the author of the brand', async () => {
  const brand = { ...env.rt.brand, name: 'Mira & Co', handle: '@mira' };
  const app = createApp({ store: env.rt.store, brand, runtime: { ...env.rt, brand }, shelf });
  const res = await post(app, 'iceberg-below/start', { name: 'My iceberg' });
  expect(res.status).toBe(201);
  const meta = await res.json() as { id: string; name: string };
  expect(meta.name).toBe('My iceberg');
  const design: Design = await env.rt.store.loadDesign(meta.id);
  const template = (await shelf.load('iceberg-below'))!;
  expect(design.format.kind).toBe('single');
  expect(design.tokens.bg).toBe(template.info.theme.colors.bg);
  const words = [...walkNodes(design.pages[0]!.root)].flatMap((n) => ('runs' in n && n.runs ? n.runs.map((r) => r.text) : [])).join('|');
  expect(words).toContain('Mira & Co');
  expect(words).toContain('@mira');
  expect(words).not.toMatch(/naplinc/i);
});

test('an unknown template is 404, a wrong body 400', async () => {
  const app = appWith();
  expect((await post(app, 'nothing/start', {})).status).toBe(404);
  expect((await post(app, 'iceberg-below/start', { name: '' })).status).toBe(400);
  expect((await post(app, 'gallery/search', { text: 'x' })).status).toBe(400);
});

test('search gives the order of the index, and compares the words themselves when the index fails', async () => {
  const [a, b] = await shelf.list();
  const ranked = await post(appWith(async () => [b!.id, 'gone', a!.id]), 'gallery/search', { text: 'calm list' });
  expect(await ranked.json()).toEqual({ ranked: true, slugs: [b!.slug, a!.slug] });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const plain = await (await post(appWith(async () => { throw new Error('no credits'); }), 'gallery/search', { text: 'iceberg' })).json() as { ranked: boolean; slugs: string[] };
  expect(plain.ranked).toBe(false);
  expect(plain.slugs[0]).toBe('iceberg-below');
});
