import { afterAll, beforeAll, expect, test } from 'vitest';
import sampleJson from '../../../../packages/schema/fixtures/sample-design.json' with { type: 'json' };
import type { Design } from '@vb/schema';
import { fakeMeasurer } from '../../../../packages/agent/test/fakeMeasurer.ts';
import { cleanDesign, testEnv, type TestEnv } from '../../../../packages/agent/test/helpers.ts';
import { makePng } from '../../../web/e2e/png.ts';
import { createApp } from '../app.ts';

let env: TestEnv;
const drawn: string[] = [];
beforeAll(async () => {
  const measurer = { ...fakeMeasurer(), screenshot: async (html: string) => { drawn.push(html); return makePng(54, 68, () => [200, 30, 30]); } };
  env = await testEnv({ design: cleanDesign(), responses: [], measurer });
});
afterAll(() => env.cleanup());

test('the picture of a version shows the page it changed, and is drawn once', async () => {
  const app = createApp({ store: env.rt.store, brand: env.rt.brand, runtime: env.rt });
  const { id } = await env.rt.store.createProject({ name: 'Two pages', design: sampleJson as unknown as Design });
  const changed = await env.rt.store.loadDesign(id);
  const last = changed.pages.at(-1)!;
  last.background = [{ type: 'solid', color: '#123456' }];
  await env.rt.store.saveVersion(id, changed, { author: 'user' });

  const picture = (n: number | string) => app.request(`/api/projects/${id}/versions/${n}/picture`);
  for (let i = 0; i < 2; i++) {
    const res = await picture(2);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('cache-control')).toContain('immutable');
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(100);
  }
  expect(drawn).toHaveLength(1);
  expect(drawn[0]).toContain(`data-vb-page="${last.id}"`);
  await picture(1);
  expect(drawn[1]).toContain(`data-vb-page="${changed.pages[0]!.id}"`);

  expect((await picture(9)).status).toBe(404);
  expect((await picture('x')).status).toBe(400);
  expect((await picture(0)).status).toBe(400);
});
