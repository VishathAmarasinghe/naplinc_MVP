import { PNG } from 'pngjs';
import { expect, test } from 'vitest';
import modelsJson from '../../../../workspace/models.json' with { type: 'json' };
import { fakeMeasurer } from '../../test/fakeMeasurer.ts';
import { baseState, sampleConcept, sampleDirection } from '../../test/graphState.ts';
import { testEnv } from '../../test/helpers.ts';
import { RunBudget } from '../models/budget.ts';
import type { ImageImpl, ImageRequest } from '../models/image.ts';
import { readTrace } from '../trace/trace.ts';
import { IMAGE_RULES, makePicture } from './makeImages.ts';

const png = (() => { const p = new PNG({ width: 40, height: 60 }); p.data.fill(200); return PNG.sync.write(p); })();
const imageBrief = { prompt: 'A single brass key on a night blue table, seen from above.', aspect: 'portrait', alt: 'A brass key on a table' };
const concept = (id: string) => sampleConcept({ id, idea: `Idea ${id}`, direction: sampleDirection({ family: 'image-led', material: 'image', imageBrief: 'A brass key on a table', boldMove: 'the key fills the page' }) });
const setup = (image: ImageImpl) => testEnv({ measurer: fakeMeasurer(), image, route: () => imageBrief });

test('a picture is described, made, stored as an asset, and paid for', async () => {
  const seen: ImageRequest[] = [];
  const env = await setup(async (req) => { seen.push(req); return { png, usage: { input: 100, output: 1000 } }; });
  try {
    const { picture, costs } = await makePicture(env.rt, baseState(env.projectId), concept('c1'), { budget: new RunBudget(1) });
    expect(picture).toEqual({ assetId: 'a1', alt: 'A brass key on a table', width: 40, height: 60 });
    expect(seen).toEqual([expect.objectContaining({ size: '1024x1536', model: modelsJson.image.model, prompt: `${imageBrief.prompt}\n${IMAGE_RULES}` })]);
    expect((await env.rt.store.listAssets(env.projectId))['a1']).toMatchObject({ rights: 'generated', alt: 'A brass key on a table' });
    expect(costs.find((c) => c.node === 'make_image')).toMatchObject({ usd: (100 * modelsJson.image.inputPerMTok + 1000 * modelsJson.image.outputPerMTok) / 1e6, branch: 'c1' });
    // The trace says what was asked for, without the picture's bytes.
    expect((await readTrace(env.rt.store, env.projectId, 'r1')).find((x) => x.node === 'make_image')!.output).toEqual({ size: '1024x1536', quality: modelsJson.image.quality, bytes: png.length });
  } finally { await env.cleanup(); }
});

test('two pictures made at the same time are two assets', async () => {
  const env = await setup(async () => ({ png }));
  try {
    const budget = new RunBudget(1);
    const out = await Promise.all(['c1', 'c2'].map((id) => makePicture(env.rt, baseState(env.projectId), concept(id), { budget })));
    expect(out.map((o) => (o.picture as { assetId: string }).assetId).sort()).toEqual(['a1', 'a2']);
  } finally { await env.cleanup(); }
});

test('a picture that fails, or that there is no money for, gives the reason and never throws', async () => {
  let calls = 0;
  const env = await setup(async () => { calls++; throw Object.assign(new Error('refused by the safety system'), { status: 400 }); });
  try {
    expect((await makePicture(env.rt, baseState(env.projectId), concept('c1'), { budget: new RunBudget(1) })).picture).toEqual({ reason: 'refused by the safety system' });
    expect((await makePicture(env.rt, baseState(env.projectId), concept('c1'), { budget: new RunBudget(modelsJson.image.usdPerImage / 2) })).picture).toEqual({ reason: 'the cost cap of the run' });
    expect(calls).toBe(1);
    expect(await env.rt.store.listAssets(env.projectId)).toEqual({});
  } finally { await env.cleanup(); }
});
