import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import modelsJson from '../../../../workspace/models.json' with { type: 'json' };
import sampleJson from '../../../../packages/schema/fixtures/sample-design.json' with { type: 'json' };
import { createRuntime, type Runtime } from '@vb/agent';
import { loadBrand, StorySlideSchema, type Design, type Operation, type ProjectMeta } from '@vb/schema';
import { words } from '../../../../packages/agent/test/team.ts';
import { createApp } from '../app.ts';

/** What the editor needs of older versions, and which slides are steps (docs/carousel-frontend-plan.md phase 2). */

let root: string;
let rt: Runtime;
let app: ReturnType<typeof createApp>;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'vb-versions-'));
  await writeFile(join(root, 'brand.json'), JSON.stringify(brandJson));
  await writeFile(join(root, 'models.json'), JSON.stringify(modelsJson));
  rt = await createRuntime({ workspace: root });
  app = createApp({ store: rt.store, brand: loadBrand(brandJson), runtime: rt });
}, 60_000);
afterAll(async () => { await rt?.measurer.close(); await rm(root, { recursive: true, force: true }); });

const send = (path: string, body: unknown) => app.request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const ops = (id: string, baseVersion: number, list: Operation[]) => send(`/api/projects/${id}/ops`, { baseVersion, author: 'user', ops: list });
const get = async (id: string) => (await (await app.request(`/api/projects/${id}`)).json()) as { meta: ProjectMeta; design: Design; steps: string[] };

test('each version has a small picture that is drawn once', async () => {
  const { id } = await rt.store.createProject({ name: 'Pictures', design: structuredClone(sampleJson) as unknown as Design });
  await ops(id, 1, [{ op: 'set', id: 'n1', path: 'style.gap', value: '40px' }]);
  for (const n of [1, 2]) {
    const res = await app.request(`/api/projects/${id}/versions/${n}/picture`);
    expect([res.status, res.headers.get('content-type')]).toEqual([200, 'image/jpeg']);
    const bytes = Buffer.from(await res.arrayBuffer());
    expect([...bytes.subarray(0, 2)]).toEqual([0xff, 0xd8]);
    expect((await rt.store.readProjectFile(id, `thumbs/versions/${n}.jpg`))!.equals(bytes)).toBe(true);
  }
  expect((await app.request(`/api/projects/${id}/versions/0/picture`)).status).toBe(400);
  expect((await app.request(`/api/projects/${id}/versions/9/picture`)).status).toBe(404);
}, 60_000);

test('a copied step is a step too, and no longer one after an undo', async () => {
  const design = structuredClone(sampleJson) as unknown as Design;
  const { id } = await rt.store.createProject({ name: 'Steps', design });
  const page = design.pages[0]!.id;
  expect((await get(id)).steps).toEqual([]);
  // The words as they are saved: texts say whether they are required.
  const { title, ...rest } = words().slides[1]!;
  const slide = StorySlideSchema.parse({ ...rest, job: 'step', texts: [], groups: [], showable: [], title: { id: title.id, text: title.text, factIds: title.factIds, note: '', kind: 'headline', required: true } });
  await rt.store.saveVersion(id, design, { author: 'agent', sides: { slides: JSON.stringify({ [page]: { slide, plan: null } }) } });
  expect((await get(id)).steps).toEqual([page]);
  const res = await ops(id, 2, [{ op: 'duplicatePage', pageId: page, as: 'pxcopy' }]);
  expect(res.status, await res.clone().text()).toBe(200);
  expect((await get(id)).steps).toEqual([page, 'pxcopy']);
  await send(`/api/projects/${id}/undo`, {});
  expect((await get(id)).steps).toEqual([page]);
});
