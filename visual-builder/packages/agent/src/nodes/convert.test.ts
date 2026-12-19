import { afterAll, expect, test } from 'vitest';
import { themeTokens, type DesignDraft } from '@vb/schema';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { baseState, branchOf, PAGE_HTML, sampleBrief, sampleConcept, sampleFacts } from '../../test/graphState.ts';
import { convertNode } from './convert.ts';

afterAll(closeSharedMeasurer);

test('convertNode turns the draft into a valid design, writes design.json and lost.json, records the round trip', async () => {
  const env = await testEnv();
  try {
    const sources = [{ id: 's1', kind: 'link' as const, url: 'https://x.example.com', publisher: 'Sonar survey', publishedAt: '2026-01-14', role: 'original' as const, paragraphs: [] }];
    const s = baseState(env.projectId, { brief: sampleBrief(), facts: sampleFacts(), sources });
    const draft: DesignDraft = {
      conceptId: 'c1', approach: 'free', tokens: themeTokens(env.rt.brand, env.rt.brand.defaultTheme), usedFactIds: ['f1'], round: 0,
      pages: [{ id: 'p1', html: PAGE_HTML.replace('</h1>', '</h1><script>x()</script>'), background: [{ type: 'gradient', angle: 160, from: '$bg', to: '$bg-dark' }] }],
    };
    const out = await convertNode(env.rt, s, { ...branchOf(sampleConcept()), draft });
    expect(out.design!.pages[0]!.root).toMatchObject({ id: 'n1', name: 'Page' });
    expect(out.design!.claims).toEqual([expect.objectContaining({ factIds: ['f1'], kind: 'factual' })]);
    expect(JSON.stringify(out.design)).toContain('Source: Sonar survey, Jan 2026');
    expect(out.lost).toEqual([expect.objectContaining({ kind: 'tag', what: '<script>' })]);
    expect(out.roundTrip).toEqual([{ pageId: 'p1', percent: expect.any(Number) }]);
    expect(out.roundTrip![0]!.percent).toBeLessThan(0.1);
    expect(out.overLimit).toBe(false);
    const saved = JSON.parse((await env.rt.store.readProjectFile(env.projectId, 'concepts/c1/design.json'))!.toString('utf8'));
    expect(saved).toEqual(out.design);
    const lost = JSON.parse((await env.rt.store.readProjectFile(env.projectId, 'concepts/c1/lost.json'))!.toString('utf8'));
    expect(lost).toEqual(out.lost);
  } finally { await env.cleanup(); }
}, 60_000);

test('convertNode with a design that fails to convert marks the branch failed with a reason', async () => {
  const env = await testEnv();
  try {
    const page = (id: string) => ({ id, html: '<div data-name="Page"><p>x</p></div>', background: [] });
    const draft: DesignDraft = { conceptId: 'c1', approach: 'free', tokens: {}, usedFactIds: [], round: 0, pages: [page('p1'), page('p2')] };
    const out = await convertNode(env.rt, baseState(env.projectId), { ...branchOf(sampleConcept()), draft });
    expect(out.status).toBe('failed');
    expect(out.reason).toMatch(/converted design is invalid/);
  } finally { await env.cleanup(); }
}, 60_000);
