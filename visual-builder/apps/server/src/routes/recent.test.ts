import { afterAll, beforeAll, expect, test } from 'vitest';
import type { RecentWork } from '@vb/schema';
import { newDesign } from '@vb/schema';
import { fakeMeasurer } from '../../../../packages/agent/test/fakeMeasurer.ts';
import { cleanDesign, testEnv, type TestEnv } from '../../../../packages/agent/test/helpers.ts';
import { createApp } from '../app.ts';
import { makePng } from '../../../web/e2e/png.ts';

let env: TestEnv;
let shots = 0;
beforeAll(async () => {
  const measurer = { ...fakeMeasurer(), screenshot: async () => { shots++; return makePng(54, 68, () => [200, 30, 30]); } };
  env = await testEnv({ design: cleanDesign(), responses: [], measurer });
});
afterAll(() => env.cleanup());

test('recent works stand in the order of their last change; each is drawn once per version', async () => {
  const app = createApp({ store: env.rt.store, brand: env.rt.brand, runtime: env.rt });
  const recent = async () => await (await app.request('/api/projects/recent')).json() as RecentWork[];
  await new Promise((r) => setTimeout(r, 15));
  const empty = await env.rt.store.createProject({ name: 'Empty', design: newDesign(env.rt.brand, 'single') });
  expect((await recent()).map((w) => w.id)).toEqual([empty.id, env.projectId]);
  expect((await app.request((await recent())[0]!.picture)).status).toBe(204);

  await new Promise((r) => setTimeout(r, 15));
  const old = (await recent())[1]!.picture;
  await env.rt.store.saveVersion(env.projectId, await env.rt.store.loadDesign(env.projectId), { author: 'user' });
  const [first] = await recent();
  expect(first!.id).toBe(env.projectId);
  expect(first!.picture).not.toBe(old);
  for (let i = 0; i < 2; i++) expect((await app.request(first!.picture)).headers.get('content-type')).toBe('image/jpeg');
  expect(shots).toBe(1);
  expect((await app.request('/api/projects/none-here/picture')).status).toBe(404);
});

test('the bin has a list of its own, with the day a post went into it', async () => {
  const app = createApp({ store: env.rt.store, brand: env.rt.brand, runtime: env.rt });
  const list = async (q = '') => await (await app.request(`/api/projects/recent${q}`)).json() as RecentWork[];
  const post = await env.rt.store.createProject({ name: 'Away', design: newDesign(env.rt.brand, 'single') });
  expect(await list('?bin=1')).toEqual([]);
  expect((await app.request(`/api/projects/${post.id}`, { method: 'DELETE' })).status).toBe(200);
  expect(await list('?bin=1')).toEqual([expect.objectContaining({ id: post.id, name: 'Away', deletedAt: expect.any(String) })]);
  expect((await list()).map((w) => w.id)).not.toContain(post.id);
});
