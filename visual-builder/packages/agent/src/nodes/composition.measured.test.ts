// Content bands and hollow panels (vb4 P1.1, P1.2) on real renders: saved designs from the quality review and the v3
// baseline, and small pages through the converter, measured in Chromium.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { runCompositionChecks, type CheckMode } from '@vb/checks';
import { DesignSchema, themeTokens, type CheckItem, type Design, type DesignDraft } from '@vb/schema';
import { closeSharedMeasurer, testEnv, type TestEnv } from '../../test/helpers.ts';
import { baseState, branchOf, sampleBrief, sampleConcept } from '../../test/graphState.ts';
import { measureDesign } from '../renderCtx.ts';
import { checkNodeV1 } from './check.ts';
import { convertNode } from './convert.ts';

const SPACE = new Set(['fill', 'largestGap', 'hollowPanel']);
const fixture = (name: string): Design => DesignSchema.parse(JSON.parse(readFileSync(new URL(`../../fixtures/composition/${name}`, import.meta.url), 'utf8')));
const example = (name: string) => readFileSync(new URL(`../../../../prompts/examples/${name}`, import.meta.url), 'utf8').replace(/^<!--[\s\S]*?-->\s*/, '');

let env: TestEnv;
beforeAll(async () => { env = await testEnv(); }, 60_000);
afterAll(async () => { await env?.cleanup(); await closeSharedMeasurer(); });

/** The space checks of a saved design's first page, measured now. */
async function savedChecks(design: Design, mode: CheckMode, archetype?: string): Promise<CheckItem[]> {
  const page = design.pages[0]!;
  const measured = await measureDesign(env.rt, env.projectId, design, [page.id]);
  return runCompositionChecks(design, page.id, measured[page.id]!.m, { mode, ...(archetype ? { archetype } : {}) }).filter((i) => SPACE.has(i.check));
}

/** The space checks of one page of model HTML, converted and checked the way generation does. */
async function htmlChecks(html: string, archetype: string, mode: CheckMode = 'generation'): Promise<CheckItem[]> {
  const s = baseState(env.projectId, { brief: sampleBrief() });
  const draft: DesignDraft = {
    conceptId: 'c1', approach: 'free', tokens: themeTokens(env.rt.brand, env.rt.brand.defaultTheme), usedFactIds: [], round: 0,
    pages: [{ id: 'p1', html, background: [{ type: 'solid', color: '$bg' }] }],
  };
  // A v3-style concept (archetype, no direction), so the archetype given here decides the layout rule.
  const { direction: _d, ...v3 } = sampleConcept({ archetype: archetype as never });
  const b = { ...branchOf(v3), draft };
  const converted = { ...b, ...(await convertNode(env.rt, s, b)) };
  return (await checkNodeV1(env.rt, converted, s, mode)).items.filter((i) => SPACE.has(i.check));
}

const brief = (items: CheckItem[]) => items.map((i) => `${i.severity} ${i.check} ${i.nodeName}`);

describe('content bands on real renders (P1.1)', () => {
  test('the E-space edit: steps pushed to the top of the stretched "Timeline" leave a run it hides (review finding C1)', async () => {
    const design = fixture('g1-espace-edit.json');
    const gen = await savedChecks(design, 'generation', 'timeline');
    expect(brief(gen)).toEqual(['error largestGap Takeaway bar']);
    expect(gen[0]!.message).toMatch(/^266px empty between Lesson 3 node and Takeaway bar \(at most 96px\); Timeline is stretched over \d+px of it$/);
    // On an edit a run under 343px is a warning; the chat gate holds an edit to the runs it adds (P6.2).
    expect(brief(await savedChecks(design, 'edit'))).toEqual(['warning largestGap Takeaway bar']);
  }, 60_000);

  test('the v3 timeline example passes for the right reason: its stops spread over the page', async () => {
    expect(await htmlChecks(example('list-timeline.html'), 'timeline')).toEqual([]);
  }, 60_000);

  test('a big statement in the optical middle passes; the same statement high on the page does not', async () => {
    const statement = (top: number) => `<div data-name="Page" style="position:relative;width:1080px;height:1350px">
      <h1 data-name="Statement" data-role="headline" style="position:absolute;left:64px;top:${top}px;width:952px;margin:0;font-size:120px;line-height:1.05;font-weight:800">Ship the seams before the services.</h1>
    </div>`;
    expect(await htmlChecks(statement(420), 'big-statement')).toEqual([]);
    expect(brief(await htmlChecks(statement(120), 'big-statement'))).toEqual(['error largestGap Statement']);
  }, 60_000);

  test('two small cards in the middle of an empty page fail fill', async () => {
    const card = (name: string) => `<div data-name="${name}" style="background:var(--panel);border-radius:24px;padding:32px;height:150px;box-sizing:border-box">
      <p data-name="${name} text" data-role="body" style="margin:0;font-size:34px">Add tracing before the split.</p></div>`;
    const html = `<div data-name="Page" style="width:1080px;height:1350px;padding:500px 64px 0;box-sizing:border-box;display:flex;flex-direction:column;gap:20px">${card('Card 1')}${card('Card 2')}</div>`;
    expect(brief(await htmlChecks(html, 'stacked-list'))).toEqual(['error fill Card 2']);
  }, 60_000);
});

describe('hollow panels on real renders (P1.2)', () => {
  test('the S6 carousel page: one tall card around a few lines fails (review finding C2)', async () => {
    const items = (await savedChecks(fixture('s6-c1-page1.json'), 'generation', 'timeline')).filter((i) => i.check === 'hollowPanel');
    expect(brief(items)).toEqual(['error hollowPanel Step 1 card']);
    expect(items[0]!.measured!.percent).toBeLessThan(55);
  }, 60_000);

  test('G1 concept 2: the "4 months" database card fails', async () => {
    const items = (await savedChecks(fixture('g1-c2-final.json'), 'generation', 'split')).filter((i) => i.check === 'hollowPanel');
    expect(brief(items)).toEqual(['error hollowPanel Database card']);
    expect(items[0]!.message).toMatch(/^Database card is \d+px tall but its content covers \d+% of it, with \d+px empty inside: shrink the panel or enlarge its content$/);
  }, 60_000);

  test('a card with its title at the top, its text at the bottom and 40px between passes; on an edit a hollow card is a warning', async () => {
    // 48px padding, a 62px title, 40px, two 46px lines of text: 290px.
    const page = (height: number) => `<div data-name="Page" style="width:1080px;height:1350px;padding:64px 64px 144px;box-sizing:border-box;display:flex;flex-direction:column;gap:40px">
      <h1 data-name="Headline" data-role="headline" style="margin:0;font-size:96px;line-height:1.02;flex:1">Three lessons from the split</h1>
      <div data-name="Card" style="background:var(--panel);border-radius:24px;padding:48px;display:flex;flex-direction:column;justify-content:space-between;height:${height}px;box-sizing:border-box">
        <h2 data-name="Card title" data-role="title" style="margin:0;font-size:56px;line-height:1.1">Start with the seams</h2>
        <p data-name="Card text" data-role="body" style="margin:0;font-size:34px;line-height:1.35">Map which modules change together before you draw a single service boundary.</p>
      </div></div>`;
    expect((await htmlChecks(page(290), 'stacked-list')).filter((i) => i.check === 'hollowPanel')).toEqual([]);
    const hollow = `<div data-name="Page" style="width:1080px;height:1350px;padding:64px 64px 144px;box-sizing:border-box;display:flex;flex-direction:column;gap:40px">
      <h1 data-name="Headline" data-role="headline" style="margin:0;font-size:96px;line-height:1.02">Three lessons</h1>
      <div data-name="Card" style="background:var(--panel);border-radius:24px;padding:48px;flex:1"><p data-name="Card text" data-role="body" style="margin:0;font-size:34px">Start with the seams.</p></div></div>`;
    expect(brief((await htmlChecks(hollow, 'stacked-list', 'edit')).filter((i) => i.check === 'hollowPanel'))).toEqual(['warning hollowPanel Card']);
  }, 60_000);
});
