import { writeFile } from 'node:fs/promises';
import { afterAll, expect, test, vi } from 'vitest';
import { ScenarioSchema } from '@vb/schema';
import { closeSharedMeasurer, sharedMeasurer } from '../../test/helpers.ts';
import { LETTER, saveFacts, saveStory, scriptRoute, TAP_INPUT, teamEnv, write } from '../../test/team.ts';
import { runScenario } from './runScenario.ts';

vi.setConfig({ testTimeout: 40_000 });
afterAll(closeSharedMeasurer);

const scenario = ScenarioSchema.parse({ id: 'C1', title: 'The tap', input: TAP_INPUT, passCriteria: ['a carousel comes out'], checks: [{ kind: 'carouselMax', usd: 1, ms: 600_000 }] });
const WORDS = [saveFacts(), saveStory(), write(LETTER)];
const byKind = (r: Awaited<ReturnType<typeof runScenario>>) => Object.fromEntries(r.criteria.map((c) => [c.kind, c.pass]));

/** With the real browser: what the fixtures draw really passes every check. VB_CAROUSEL_PNG=<file> also saves the picture. */
test('a whole carousel is judged: every slide there, one style, nothing blocked, reviewed', async () => {
  const t = await teamEnv(WORDS, { measurer: await sharedMeasurer() });
  try {
    const r = await runScenario(t.rt, scenario);
    expect(r.criteria.filter((c) => !c.pass)).toEqual([]);
    expect(byKind(r)).toMatchObject({ slidesComplete: true, oneStyle: true, nothingBlocked: true, reviewed: true, carouselMax: true });
    const png = (await t.rt.store.readProjectFile(r.projectId, r.picture!))!;
    if (process.env.VB_CAROUSEL_PNG) await writeFile(process.env.VB_CAROUSEL_PNG, png);
  } finally { await t.cleanup(); }
});

test('a slide that is only set plainly fails the scenario, by name', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const boom = () => new Error('model exploded');
  const t = await teamEnv(WORDS, { scripts: scriptRoute({ 'slide:p4': [boom(), boom()] }) });
  try {
    const r = await runScenario(t.rt, scenario);
    expect(r.criteria.find((c) => c.kind === 'slidesComplete')).toMatchObject({ pass: false, detail: expect.stringContaining('set plainly: p4') });
  } finally { error.mockRestore(); await t.cleanup(); }
});

test('storyline only: the run ends after the approved words, and nothing is asked of a carousel that was not drawn', async () => {
  const t = await teamEnv(WORDS);
  try {
    const r = await runScenario({ ...t.rt, storylineOnly: true }, { ...scenario, checks: [] });
    expect([r.status, r.picture]).toEqual(['done', null]);
    expect(Object.keys(byKind(r))).not.toContain('slidesComplete');
    expect(r.storyline).toContain('tap');
  } finally { await t.cleanup(); }
});
