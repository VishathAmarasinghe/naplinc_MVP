import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRuntime, type Runtime } from '@vb/agent';
import { apply } from '@vb/ops';
import { walkNodes, type Design, type ElementNode, type GalleryTemplate, type ProjectMeta, type TemplatePlan, type TemplateSlidePlan } from '@vb/schema';
import { templateShelf } from '@vb/templates';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createApp } from '../app.ts';

/** Templates by hand, with the real templates and a real browser that measures. No model. */

let root: string;
let rt: Runtime;
let app: ReturnType<typeof createApp>;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'vb-use-template-'));
  // The fonts too: the words are measured with them.
  for (const f of ['brand.json', 'models.json', 'fonts']) await cp(fileURLToPath(new URL(`../../../../workspace/${f}`, import.meta.url)), join(root, f), { recursive: true });
  rt = await createRuntime({ workspace: root });
  app = createApp({ store: rt.store, brand: rt.brand, icons: rt.icons, runtime: rt, shelf: templateShelf(fileURLToPath(new URL('../../../../templates/catalog.json', import.meta.url))) });
}, 60_000);
afterAll(async () => { await rt.measurer.close(); await rm(root, { recursive: true, force: true }); });

const post = (path: string, body: unknown) => app.request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const wordsOf = (d: Design) => d.pages.map((p) => [...walkNodes(p.root)].map((n) => ((n as ElementNode).runs ?? []).map((r) => r.text).join('')).filter(Boolean).join(' ').replace(/\s+/g, ' '));
const TEXT = 'Five steps to a calm review\n\nWrite the timeline. Put the times down before anybody talks about causes.\n\nFind the factors\n- Alerts came late\n- The runbook was old\n- Nobody was on call\n\nLearn, do not blame\nSave this for your next incident';

test('the gallery: every template with its look and pictures that exist', async () => {
  const list = await (await app.request('/api/templates/gallery')).json() as GalleryTemplate[];
  expect(list).toHaveLength(18);
  for (const t of list) { expect(t.slides.length).toBeGreaterThan(2); expect(t.look.grounds.middle.length).toBeGreaterThan(0); }
  const res = await app.request(list[0]!.slides[0]!.picture);
  expect([res.status, res.headers.get('content-type')]).toEqual([200, 'image/jpeg']);
  for (const path of ['/api/templates/nope/slides/start/picture', `/api/templates/${list[0]!.slug}/slides/nope/picture`, '/api/templates/..%2f..%2fetc/slides/start/picture']) expect((await app.request(path)).status, path).toBe(404);
});

test('a carousel from sample words, and one from pasted text that was looked at first', async () => {
  const sample = await post('/api/templates/beige-line-art/start', {});
  expect(sample.status).toBe(201);
  const meta = await sample.json() as ProjectMeta;
  expect((await rt.store.loadDesign(meta.id)).pages).toHaveLength(5);

  const draft = await (await post('/api/templates/lilac-soft-arcs/draft', { text: TEXT })).json() as { design: Design; slides: TemplateSlidePlan[] };
  expect(draft.slides.map((s) => s.problems)).toEqual([[], [], [], []]);
  const said = wordsOf(draft.design).join(' ');
  for (const line of ['Five steps to a calm review', 'Write the timeline.', 'Put the times down before anybody talks about causes.', 'Alerts came late', 'The runbook was old', 'Nobody was on call', 'Save this for your next incident']) expect(said).toContain(line);
  const made = await (await post('/api/templates/lilac-soft-arcs/start', { text: TEXT })).json() as ProjectMeta;
  expect(made.name).toBe('Five steps to a calm review');
  expect(wordsOf(await rt.store.loadDesign(made.id))).toEqual(wordsOf(draft.design));
}, 60_000);

test('on a carousel: nothing is saved, a layout and a text can be chosen, and an old version is refused', async () => {
  const { id } = await (await post('/api/templates/lilac-soft-arcs/start', { text: TEXT })).json() as ProjectMeta;
  const design = await rt.store.loadDesign(id);
  const ask = async (body: object) => { const res = await post(`/api/projects/${id}/template`, { template: 'beige-line-art', take: 'slides', version: design.version, ...body }); expect(res.status, await res.clone().text()).toBe(200); return await res.json() as TemplatePlan; };
  const plan = await ask({});
  expect(await rt.store.loadDesign(id)).toEqual(design);
  const out = apply(design, plan.ops, { author: 'user' });
  expect(out.skipped).toEqual([]);
  expect(out.design.pages.map((p) => p.id)).toEqual(design.pages.map((p) => p.id));
  expect(wordsOf(out.design)[2]).toContain('The runbook was old');
  const middle = design.pages[2]!.id;
  expect((await ask({ choices: { [middle]: { layout: 'own' } } })).slides[2]).toMatchObject({ layout: null, why: 'you chose its own layout' });
  const by = await ask({ choices: { [middle]: { layout: 'middle-step' } } });
  expect(by.slides[2]!.layout).toBe('middle-step');
  const extra = by.slides[2]!.texts.find((t) => t.state === 'extra');
  if (extra) {
    const less = await ask({ choices: { [middle]: { layout: 'middle-step', out: [extra.id] } } });
    expect(less.slides[2]!.texts.find((t) => t.id === extra.id)?.state).toBe('out');
    expect(wordsOf(apply(design, less.ops, { author: 'user' }).design)[2]).not.toContain(extra.text);
  }
  const look = await ask({ take: 'look' });
  expect(wordsOf(apply(design, look.ops, { author: 'user' }).design)).toEqual(wordsOf(design));
  expect((await post(`/api/projects/${id}/template`, { template: 'beige-line-art', take: 'look', version: design.version + 1 })).status).toBe(409);
}, 60_000);

test('refuses what it cannot use', async () => {
  const eleven = Array.from({ length: 11 }, (_, i) => `Slide ${i}`).join('\n\n');
  for (const text of ['', '  \n ', eleven, 'x'.repeat(12_001)]) expect((await post('/api/templates/beige-line-art/draft', { text })).status).toBe(400);
  expect((await post('/api/templates/nope/start', {})).status).toBe(404);
  expect((await post('/api/projects/../template', { template: 'beige-line-art', take: 'look', version: 1 })).status).toBe(404);
});
