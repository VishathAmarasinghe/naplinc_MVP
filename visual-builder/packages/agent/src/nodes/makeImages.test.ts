import type { BaseMessage } from '@langchain/core/messages';
import { PNG } from 'pngjs';
import { expect, test } from 'vitest';
import modelsJson from '../../../../workspace/models.json' with { type: 'json' };
import type { Concept, RunEvent } from '@vb/schema';
import { fakeMeasurer } from '../../test/fakeMeasurer.ts';
import { baseState, branchOf, conceptsLlm, designLlm, sampleBrief, sampleConcept, sampleDirection, sampleFacts } from '../../test/graphState.ts';
import { testEnv } from '../../test/helpers.ts';
import { runBranch } from '../graph/branch.ts';
import type { GraphState } from '../graph/types.ts';
import { RunBudget } from '../models/budget.ts';
import type { ImageImpl, ImageRequest } from '../models/image.ts';
import { readTrace } from '../trace/trace.ts';
import { conceptsNode } from './concepts.ts';
import { IMAGE_RULES, pictureConcepts } from './makeImages.ts';

const all = (m: BaseMessage[]) => m.map((x) => (typeof x.content === 'string' ? x.content : JSON.stringify(x.content))).join('\n');
const png = (() => { const p = new PNG({ width: 40, height: 60 }); p.data.fill(200); return PNG.sync.write(p); })();
const imageBrief = { prompt: 'A single brass key on a night blue table, seen from above.', aspect: 'portrait', alt: 'A brass key on a table' };
const review = { scores: { hierarchy: 4, focus: 4, balance: 4, typography: 4, spacing: 4, polish: 4 }, findings: [], summary: 'Clean.' };
const keep = { critique: ['Fine.'], verdict: 'keep', pages: [], usedFactIds: [] };

const imageConcept = (id: string): Concept => sampleConcept({ id, idea: `Idea ${id}`, direction: sampleDirection({ family: 'image-led', material: 'image', imageBrief: 'A brass key on a table', boldMove: 'the key fills the page' }) });
const placed = '<div data-name="Page" style="position:relative;width:1080px;height:1350px;padding:64px"><h1 data-name="Headline" data-role="headline" style="font-size:96px">One key</h1><div data-image="a1" data-name="Key" style="width:952px;height:560px"></div></div>';

/** A run whose model answers every kind of call; `users` collects what the design calls were sent. */
async function setup(image?: ImageImpl, html = placed) {
  const users: string[] = [];
  const kinds: string[] = [];
  const env = await testEnv({
    measurer: fakeMeasurer(), ...(image ? { image } : {}),
    route: (m) => {
      const t = all(m);
      if (t.includes('You write one prompt for an image-generation model')) { kinds.push('image_brief'); return imageBrief; }
      if (t.includes('## This task: look at your page and make it better')) return keep;
      if (t.includes('Mode: generation')) return review;
      if (t.includes('Design this single post')) { kinds.push('design'); users.push(all(m.slice(1))); return designLlm({ pages: [{ ...designLlm().pages[0]!, html }] }); }
      return undefined;
    },
  });
  const state = (concepts: Concept[], over: Partial<GraphState> = {}) => baseState(env.projectId, { brief: sampleBrief(), facts: sampleFacts(), concepts, ...over });
  return { env, users, kinds, state };
}
const fakeImage = (seen: ImageRequest[] = []): ImageImpl => async (req) => { seen.push(req); return { png, usage: { input: 100, output: 1000 } }; };

test('an image concept gets a stored picture before its design call; another concept does not', async () => {
  const seen: ImageRequest[] = [];
  const { env, users, kinds, state } = await setup(fakeImage(seen));
  try {
    const events: RunEvent[] = [];
    const s = state([imageConcept('c1'), sampleConcept({ id: 'c2' })]);
    const one = await runBranch(env.rt, s, 'c1', (e) => events.push(e), new RunBudget(1));
    const two = await runBranch(env.rt, s, 'c2', () => {}, new RunBudget(1));
    const b = one.branches!['c1']!;
    expect(b.picture).toEqual({ assetId: 'a1', alt: 'A brass key on a table', width: 40, height: 60 });
    expect(two.branches!['c2']!.picture).toBeUndefined();
    expect(kinds).toEqual(['image_brief', 'design', 'design']);
    expect(seen).toEqual([expect.objectContaining({ size: '1024x1536', model: modelsJson.image.model, prompt: `${imageBrief.prompt}\n${IMAGE_RULES}` })]);
    expect((await env.rt.store.listAssets(env.projectId))['a1']).toMatchObject({ rights: 'generated', alt: 'A brass key on a table', prompt: expect.stringContaining('brass key') });
    // The design call is told the asset id and shown the picture; the other concept's call knows nothing of it.
    expect(users[0]).toContain('Generated image a1 (40×60 px, attached)');
    expect(users[0]).toContain('data:image/png;base64,');
    expect(users[1]).not.toContain('Generated image');
    // The picture is in the design, and its cost is the run's: 100 × $5/M + 1000 × $30/M.
    expect(JSON.stringify(b.design)).toContain('"asset":"a1"');
    expect(one.costs!.find((c) => c.node === 'make_image')).toMatchObject({ usd: (100 * modelsJson.image.inputPerMTok + 1000 * modelsJson.image.outputPerMTok) / 1e6, branch: 'c1' });
    expect(events.filter((e) => 'node' in e && e.node === 'make_image').map((e) => (e as { label: string }).label)).toEqual(['Making a picture for concept 1', 'Made a picture for concept 1']);
    // The trace says what was asked for, without the picture's bytes.
    const trace = (await readTrace(env.rt.store, env.projectId, 'r1')).find((x) => x.node === 'make_image')!;
    expect(trace.output).toEqual({ size: '1024x1536', quality: modelsJson.image.quality, bytes: png.length });
  } finally { await env.cleanup(); }
});

test('two pictures made at the same time are two assets', async () => {
  const { env, state } = await setup(fakeImage());
  try {
    const s = state([imageConcept('c1'), imageConcept('c2')]);
    const budget = new RunBudget(1);
    const out = await Promise.all(['c1', 'c2'].map((id) => runBranch(env.rt, s, id, () => {}, budget)));
    expect(out.map((o, i) => o.branches![`c${i + 1}`]!.picture!.assetId).sort()).toEqual(['a1', 'a2']);
  } finally { await env.cleanup(); }
});

test('a failed picture never fails the concept: it is designed with type, icons or a diagram', async () => {
  const { env, users, state } = await setup(async () => { throw Object.assign(new Error('refused by the safety system'), { status: 400 }); });
  try {
    const events: RunEvent[] = [];
    const out = await runBranch(env.rt, state([imageConcept('c1')]), 'c1', (e) => events.push(e), new RunBudget(1));
    expect(out.branches!['c1']).toMatchObject({ picture: { reason: 'refused by the safety system' } });
    expect(out.branches!['c1']!.status).not.toBe('failed');
    expect(users[0]).toContain('There is no picture for this concept');
    expect(users[0]).toContain('material type, icons or a diagram');
    expect(users[0]).not.toContain('A brass key on a table');
    expect(events).toContainEqual(expect.objectContaining({ type: 'step_done', node: 'make_image', label: 'No picture for concept 1: designing without one' }));
    expect(await env.rt.store.listAssets(env.projectId)).toEqual({});
  } finally { await env.cleanup(); }
});

test('no money left for a picture: the image model is not called and the design goes on', async () => {
  const seen: ImageRequest[] = [];
  const { env, state } = await setup(fakeImage(seen));
  try {
    const out = await runBranch(env.rt, state([imageConcept('c1')]), 'c1', () => {}, new RunBudget(modelsJson.image.usdPerImage / 2));
    expect(seen).toEqual([]);
    expect(out.branches!['c1']).toMatchObject({ picture: { reason: 'the cost cap of the run' } });
    expect(out.branches!['c1']!.design).toBeDefined();
  } finally { await env.cleanup(); }
});

test('at most two pictures per run, "three more" included; none when image generation is off', async () => {
  const on = await setup(fakeImage());
  const off = await setup();
  try {
    const three = ['c1', 'c2', 'c3'].map(imageConcept);
    expect(pictureConcepts(on.env.rt, on.state(three))).toEqual(['c1', 'c2']);
    expect(pictureConcepts(off.env.rt, off.state(three))).toEqual([]);
    const done = { ...branchOf(three[0]!), picture: { assetId: 'a1', alt: 'x', width: 1, height: 1 } };
    const failed = { ...branchOf(three[0]!), picture: { reason: 'x' } };
    const more = [...three, imageConcept('c4'), imageConcept('c5')];
    expect(pictureConcepts(on.env.rt, on.state(more, { branches: { c1: done, c2: failed, c3: failed } }))).toEqual(['c4']);
    expect(pictureConcepts(on.env.rt, on.state(more, { branches: { c1: done, c2: done, c3: failed } }))).toEqual([]);
  } finally { await on.env.cleanup(); await off.env.cleanup(); }
});

test('the concepts prompt offers pictures, and the image-led family, only when the run can make them', async () => {
  const system = async (image?: ImageImpl) => {
    const env = await testEnv({ measurer: fakeMeasurer(), responses: [conceptsLlm()], ...(image ? { image } : {}) });
    try {
      await conceptsNode(env.rt, baseState(env.projectId, { brief: sampleBrief() }));
      return String(env.fake.calls[0]![0]!.content);
    } finally { await env.cleanup(); }
  };
  const on = await system(fakeImage());
  expect(on).toContain('available in this run, for at most 2 concepts');
  expect(on).toContain('image-led (');
  expect(await system()).not.toContain('image-led');
});

test('the post decides first whether it needs a picture: when it says no, an image concept is sent back once, then settled to icons', async () => {
  const llm = (needed: boolean) => {
    const c = conceptsLlm();
    c.picture = { needed, reason: 'x' };
    c.concepts[0]!.direction = sampleDirection({ family: 'image-led', material: 'image', imageBrief: 'A brass key on a table' });
    return c;
  };
  const run = async (needed: boolean) => {
    const env = await testEnv({ measurer: fakeMeasurer(), responses: [llm(needed), llm(needed)], image: fakeImage() });
    try {
      const out = await conceptsNode(env.rt, baseState(env.projectId, { brief: sampleBrief() }));
      return { first: out.concepts![0]!.direction!, calls: env.fake.calls };
    } finally { await env.cleanup(); }
  };
  const yes = await run(true);
  expect(yes.calls).toHaveLength(1);
  expect(yes.first).toMatchObject({ family: 'image-led', material: 'image' });
  const no = await run(false);
  expect(no.calls).toHaveLength(2);
  expect(String(no.calls[1]![1]!.content)).toContain('material "image" is not available in this run (you decided this post needs no picture)');
  expect(no.first).toMatchObject({ material: 'icons', imageBrief: null });
  expect(no.first.family).not.toBe('image-led');
});
