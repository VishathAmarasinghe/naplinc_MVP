import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { loadBrand } from '@vb/schema';
import { FileStore } from '@vb/store';
import { createApp } from '../app.ts';

let root: string;
let app: ReturnType<typeof createApp>;
const start = () => createApp({ store: new FileStore(root), brand: loadBrand(brandJson) });
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'vb-pal-')); app = start(); });
afterEach(() => rm(root, { recursive: true, force: true }));
const send = (method: string, path: string, body?: unknown) => app.request(path, { method, headers: { 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const colors = { bg: '#FFFFFF', ink: '#111111', accent: '#CC0000' };
type List = { slug: string; name: string }[];

test('own palettes are saved, stay after a restart, and can be removed; two at once are both kept', async () => {
  expect(await (await app.request('/api/palettes')).json()).toEqual([]);
  const made = await Promise.all(['One', 'Two', 'Three'].map((name) => send('POST', '/api/palettes', { name, colors })));
  expect(made.map((r) => r.status)).toEqual([201, 201, 201]);
  app = start();
  const list = await (await app.request('/api/palettes')).json() as List;
  expect(list.map((p) => p.name)).toEqual(['Three', 'Two', 'One']);
  expect(new Set(list.map((p) => p.slug)).size).toBe(3);
  const left = await (await send('DELETE', `/api/palettes/${list[1]!.slug}`)).json() as List;
  expect(left.map((p) => p.name)).toEqual(['Three', 'One']);
});

test('what is no palette is refused', async () => {
  for (const body of [{}, { name: ' ', colors }, { name: 'x'.repeat(41), colors }, { name: 'A', colors: { ...colors, bg: 'red' } }, { name: 'A', colors, more: 1 }]) expect((await send('POST', '/api/palettes', body)).status).toBe(400);
  expect(await (await app.request('/api/palettes')).json()).toEqual([]);
});
