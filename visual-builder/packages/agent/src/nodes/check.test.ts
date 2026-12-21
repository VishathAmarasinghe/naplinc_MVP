import { afterAll, expect, test } from 'vitest';
import { themeTokens, type DesignDraft } from '@vb/schema';
import { fakeMeasurer } from '../../test/fakeMeasurer.ts';
import { cleanDesign, closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { baseState, branchOf, sampleBrief, sampleConcept, sampleDirection, sampleFacts } from '../../test/graphState.ts';
import { checkNodeV1 } from './check.ts';
import { convertNode } from './convert.ts';

afterAll(closeSharedMeasurer);

const SHORT_PAGE = `<div data-name="Page" style="padding:64px;display:flex;flex-direction:column;gap:32px">
  <h1 data-name="Headline" data-role="headline" style="font-size:72px;margin:0">One key, every door</h1>
  <p data-name="Note" data-role="body" style="font-size:28px;margin:0">Use a different password for each account.</p>
</div>`;

test('a carousel cover is held to its own must-include terms until the other pages exist (live run 2026-12-20)', async () => {
  const env = await testEnv({ measurer: fakeMeasurer() });
  try {
    const concept = sampleConcept();
    const design = cleanDesign((d) => { d.pages = [d.pages[0]!]; });
    const pagePlan = [{ role: 'cover' as const, message: 'Pick a manager with shared vaults' }, { role: 'closing' as const, message: 'Turn on two-factor sign-in' }];
    const s = baseState(env.projectId, { input: { kind: 'idea', text: 'x', format: 'carousel' }, brief: sampleBrief({ mustInclude: ['shared vaults', 'two-factor sign-in'] }), facts: sampleFacts() });
    const b = { ...branchOf(concept), design, draft: { conceptId: 'c1', approach: 'free' as const, tokens: design.tokens, pages: [], usedFactIds: [], round: 0, pagePlan } };
    const missing = (await checkNodeV1(env.rt, b, s)).items.filter((i) => i.check === 'mustInclude').map((i) => i.message);
    expect(missing).toEqual(['Must-include "shared vaults" is not on the page']);
  } finally { await env.cleanup(); }
});

test('the generation check measures fill and must-include terms as errors (SYSTEM-CHANGES §4)', async () => {
  const env = await testEnv();
  try {
    const s = baseState(env.projectId, { brief: sampleBrief({ mustInclude: ['62%'] }) });
    const draft: DesignDraft = {
      conceptId: 'c1', approach: 'free', tokens: themeTokens(env.rt.brand, env.rt.brand.defaultTheme), usedFactIds: [], round: 0,
      pages: [{ id: 'p1', html: SHORT_PAGE, background: [] }],
    };
    const b = { ...branchOf(sampleConcept({ direction: sampleDirection({ family: 'stacked-rows' }) })), draft };
    const converted = { ...b, ...(await convertNode(env.rt, s, b)) };
    const report = await checkNodeV1(env.rt, converted, s);
    const byCheck = Object.fromEntries(report.items.map((i) => [i.check, i]));
    expect(byCheck['fill']).toMatchObject({ severity: 'error', pageId: 'p1', nodeName: 'Note' });
    // A big statement is held to the balance of the space around it instead of fill (vb4 P1.1; the balance itself is
    // tested with the real measurer in composition.measured.test.ts). v4 concepts name it by their family (P2.1).
    const statement = { ...b, concept: sampleConcept({ direction: sampleDirection({ family: 'type-poster' }) }) };
    const balanced = await checkNodeV1(env.rt, { ...statement, ...(await convertNode(env.rt, s, statement)) }, s);
    expect(balanced.items.map((i) => i.check)).not.toContain('fill');
    expect(byCheck['mustInclude']).toMatchObject({ severity: 'error', message: 'Must-include "62%" is not on the page' });
    expect(report.passed).toBe(false);
  } finally { await env.cleanup(); }
}, 60_000);

test('a closing line that says the brief\'s core message again is a warning in the generation check (vb4 P2.4)', async () => {
  const env = await testEnv();
  try {
    const s = baseState(env.projectId, { brief: sampleBrief() });
    const html = SHORT_PAGE.replace('</div>', '<p data-name="Closing line" data-role="title" style="font-size:40px;margin:0">Reuse one password and every account falls</p></div>');
    const draft: DesignDraft = { conceptId: 'c1', approach: 'free', tokens: themeTokens(env.rt.brand, env.rt.brand.defaultTheme), usedFactIds: [], round: 0, pages: [{ id: 'p1', html, background: [] }] };
    const b = { ...branchOf(sampleConcept()), draft };
    const report = await checkNodeV1(env.rt, { ...b, ...(await convertNode(env.rt, s, b)) }, s);
    expect(report.items.filter((i) => i.check === 'restatesHeadline')).toEqual([expect.objectContaining({ severity: 'warning', nodeName: 'Closing line' })]);
  } finally { await env.cleanup(); }
}, 60_000);
