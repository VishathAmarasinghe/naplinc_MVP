import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, expect, test } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { loadBrand, newDesign, UPLOAD_MAX_BYTES, type Asset, type OwnBrand } from '@vb/schema';
import { FileStore } from '@vb/store';
import { createApp } from '../app.ts';

/** The user's brand on the server: what is taken, what is refused, and that nothing gets lost. */

let root: string;
let store: FileStore;
let app: ReturnType<typeof createApp>;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'vb-brand-'));
  await writeFile(join(root, 'brand.json'), JSON.stringify(brandJson));
  store = new FileStore(root);
  app = createApp({ store, brand: loadBrand(brandJson) });
});
afterEach(() => rm(root, { recursive: true, force: true }));

const words = { name: 'Ann Lee', handle: '@ann', company: 'Acme', website: 'acme.com' };
const put = (body: unknown, headers: Record<string, string> = {}) => app.request('/api/brand/kit', { method: 'PUT', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const upload = (which: string, data: Buffer, headers: Record<string, string> = {}) => { const form = new FormData(); form.append('file', new File([new Uint8Array(data)], '../../evil.png')); return app.request(`/api/brand/kit/${which}`, { method: 'POST', body: form, headers }); };
const picture = (w: number, h: number, background = '#E4572E') => sharp({ create: { width: w, height: h, channels: 3, background } });
const kit = async () => await (await app.request('/api/brand/kit')).json() as OwnBrand;

test('entered, kept, and the old name remembered; an edit made on an old state is refused', async () => {
  expect(await kit()).toMatchObject({ revision: 0, words: { name: 'Naplinc', handle: '@naplinc' }, former: [] });
  const one = await (await put({ revision: 0, words })).json() as OwnBrand;
  expect(one).toMatchObject({ revision: 1, words, former: [{ name: 'Naplinc' }] });
  const late = await put({ revision: 0, words: { ...words, name: 'Bo' } });
  expect(late.status).toBe(409);
  expect(await late.json()).toMatchObject({ error: 'stale', latest: { revision: 1, words } });
  const both = await Promise.all(['Bo', 'Cy'].map((name) => put({ revision: 1, words: { ...words, name } })));
  expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
  // The same again changes nothing.
  const now = await kit();
  expect((await (await put({ revision: now.revision, words: now.words })).json() as OwnBrand).revision).toBe(now.revision);
  const colors = { bg: '#FFFFFF', ink: '#111111', accent: '#5B4BDB' };
  await put({ revision: now.revision, words, colors, fonts: { heading: { family: 'Lora', weight: 700 }, body: { family: 'Inter', weight: 400 } } });
  expect(await kit()).toMatchObject({ colors, fonts: { heading: { family: 'Lora' } } });
  await put({ revision: now.revision + 1, words });
  expect((await kit()).colors).toBeUndefined();
});

test('refuses what is no brand, and requests from other websites', async () => {
  for (const body of [null, {}, { revision: 0, words: { ...words, name: 'x'.repeat(41) } }, { revision: 0, words: { ...words, website: 'javascript:alert(1)' } }, { revision: 0, words, photo: { file: '../brand.json' } }, { revision: 0, words, colors: { bg: 'red', ink: '#111111', accent: '#111111' } }, { revision: 0, words, fonts: { heading: { family: "x';}", weight: 400 }, body: { family: 'Inter', weight: 400 } } }]) expect((await put(body)).status).toBe(400);
  expect((await put({ revision: 0, words: { ...words, name: 'x'.repeat(200_000) } })).status).toBe(413);
  for (const site of ['cross-site', 'same-site']) expect((await put({ revision: 0, words }, { 'sec-fetch-site': site })).status).toBe(403);
  expect((await upload('photo', await picture(20, 20).png().toBuffer(), { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
  expect((await kit()).revision).toBe(0);
  expect((await put({ revision: 0, words }, { 'sec-fetch-site': 'same-origin' })).status).toBe(200);
});

test('a photo is made smaller and loses its metadata; it is copied into a carousel once', async () => {
  const from = await picture(3000, 2000).withExif({ IFD0: { Copyright: 'secret place' } }).jpeg().toBuffer();
  const res = await upload('photo', from);
  expect(res.status).toBe(201);
  const { photo } = await res.json() as OwnBrand;
  expect(photo).toMatchObject({ width: 1024, height: 683, mime: 'image/jpeg' });
  expect(photo!.file).toMatch(/^photo-[0-9a-f]{16}\.jpg$/);
  const served = await app.request(`/files/brand/${photo!.file}`);
  expect(served.status).toBe(200);
  expect(served.headers.get('x-content-type-options')).toBe('nosniff');
  expect((await sharp(Buffer.from(await served.arrayBuffer())).metadata()).exif).toBeUndefined();

  const { id } = await store.createProject({ name: 'One', design: newDesign(loadBrand(brandJson), 'carousel') });
  const take = async () => await (await app.request(`/api/projects/${id}/brand/photo`, { method: 'POST' })).json() as Asset;
  const [a, b] = await Promise.all([take(), take()]);
  expect(a.id).toBe(b.id);
  expect(Object.keys(await store.listAssets(id))).toEqual([a.id]);
  expect((await app.request(`/api/projects/${id}/brand/logo`, { method: 'POST' })).status).toBe(404);
  expect((await app.request('/api/projects/nope/brand/photo', { method: 'POST' })).status).toBe(404);

  // Another one takes its place, and the file of the first goes; the carousel keeps its copy.
  await upload('photo', await picture(500, 500, '#335577').png().toBuffer());
  expect((await readdir(join(root, 'brand'))).filter((f) => f.startsWith('photo'))).toHaveLength(1);
  expect((await take()).id).not.toBe(a.id);
  expect((await app.request(`/files/projects/${id}/assets/${a.file}`)).status).toBe(200);
  expect((await (await app.request('/api/brand/kit/photo', { method: 'DELETE' })).json() as OwnBrand).photo).toBeUndefined();
});

test('refuses files that are no pictures, too large ones, and paths', async () => {
  expect((await upload('photo', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>'))).status).toBe(415);
  expect((await upload('photo', Buffer.from('hello'))).status).toBe(422);
  expect((await upload('photo', Buffer.alloc(UPLOAD_MAX_BYTES + 200_000))).status).toBe(413);
  // A small file that unpacks to 160 million pixels.
  const bomb = await picture(16_000, 10_000).png({ compressionLevel: 9 }).toBuffer();
  expect(bomb.length).toBeLessThan(2_000_000);
  expect((await upload('logo', bomb)).status).toBe(413);
  expect((await upload('kit', Buffer.from('x'))).status).toBe(404);
  await put({ revision: 0, words });
  for (const path of ['brand/kit.json', 'brand/photo-0123.png', 'brand.json', 'brand/photo-0123456789abcdef.png/..']) expect((await app.request(`/files/${path}`)).status, path).toBeGreaterThanOrEqual(400);
});
