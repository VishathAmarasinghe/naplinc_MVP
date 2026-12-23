import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { loadBrand, type Asset, type ProjectMeta } from '@vb/schema';
import { FileStore } from '@vb/store';
import { createApp } from '../app.ts';

let root: string;
let app: ReturnType<typeof createApp>;
let id: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'vb-assets-'));
  app = createApp({ store: new FileStore(root), brand: loadBrand(brandJson) });
  const res = await app.request('/api/projects', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Up', format: 'single' }) });
  id = ((await res.json()) as ProjectMeta).id;
});
afterEach(() => rm(root, { recursive: true, force: true }));

const upload = (buf: Buffer, name = 'photo.jpg', type = 'image/jpeg') => {
  const form = new FormData();
  form.append('file', new File([new Uint8Array(buf)], name, { type }));
  return app.request(`/api/projects/${id}/assets`, { method: 'POST', body: form });
};
const assetFiles = async () => (await readdir(join(root, 'projects', id, 'assets')).catch(() => [] as string[])).filter((f) => f !== 'meta.json').sort();

describe('POST /api/projects/:id/assets', () => {
  test('route writes a1 and a1.preview and returns Asset; error leaves assets/ empty', async () => {
    const bad = await upload(Buffer.from('garbage'.repeat(50)));
    expect(bad.status).toBe(422);
    expect(await bad.json()).toEqual({ error: 'corrupt', message: 'The image could not be read' });
    expect(await assetFiles()).toEqual([]);

    const jpg = await sharp({ create: { width: 400, height: 200, channels: 3, background: '#808080' } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const res = await upload(jpg);
    expect(res.status).toBe(201);
    const asset = (await res.json()) as Asset;
    expect(asset).toMatchObject({ id: 'a1', mime: 'image/jpeg', width: 200, height: 400 });
    expect(await assetFiles()).toEqual(['a1.jpg', 'a1.preview.jpg']);
    const listed = (await (await app.request(`/api/projects/${id}`)).json()) as { assets: Record<string, Asset> };
    expect(listed.assets.a1?.width).toBe(200);
  });

  test('unsupported and too large give 415 and 413 with clear messages', async () => {
    const gif = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#FF0000' } }).gif().toBuffer();
    const r1 = await upload(gif, 'a.gif', 'image/gif');
    expect(r1.status).toBe(415);
    expect(await r1.json()).toEqual({ error: 'unsupported', message: 'Unsupported image type: use PNG, JPEG or WebP' });
    const r2 = await upload(Buffer.alloc(16 * 1024 * 1024), 'big.jpg');
    expect(r2.status).toBe(413);
    expect(await r2.json()).toEqual({ error: 'too_large', message: 'Image is larger than 15 MB' });
    expect(await assetFiles()).toEqual([]);
  });

  test('a request without a file is a 400', async () => {
    const res = await app.request(`/api/projects/${id}/assets`, { method: 'POST', body: new FormData() });
    expect(res.status).toBe(400);
  });

  test('unknown project is a 404', async () => {
    const form = new FormData();
    form.append('file', new File([new Uint8Array([1, 2, 3])], 'x.jpg'));
    const res = await app.request('/api/projects/nope-zzzzzz/assets', { method: 'POST', body: form });
    expect(res.status).toBe(404);
  });
});
