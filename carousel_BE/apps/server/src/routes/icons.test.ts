import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { createIconIndex } from '@vb/assets';
import { loadBrand } from '@vb/schema';
import { FileStore } from '@vb/store';
import { createApp } from '../app.ts';

let root: string;
let app: ReturnType<typeof createApp>;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'vb-icons-'));
  const icons = await createIconIndex(fileURLToPath(new URL('../../../../packages/assets/fixtures/icons', import.meta.url)));
  app = createApp({ store: new FileStore(root), brand: loadBrand(brandJson), icons });
});
afterAll(() => rm(root, { recursive: true, force: true }));

describe('icons API', () => {
  test('GET /api/icons/search ranks by score', async () => {
    const res = await app.request('/api/icons/search?q=growth&limit=1');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([{ name: 'tabler:trending-up', score: 20 }]);
  });

  test('GET /api/icons/svg returns known names and omits unknown ones', async () => {
    const res = await app.request('/api/icons/svg?names=tabler:key,tabler:nope');
    const body = (await res.json()) as Record<string, string>;
    expect(Object.keys(body)).toEqual(['tabler:key']);
    expect(body['tabler:key']).toContain('<svg');
  });

  test('missing q gives []', async () => {
    expect(await (await app.request('/api/icons/search')).json()).toEqual([]);
  });
});
