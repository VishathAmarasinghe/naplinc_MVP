import { afterAll, expect, test } from 'vitest';
import { themeTokens, type CheckItem, type DesignDraft, type DesignFinding } from '@vb/schema';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { baseState, branchOf, designLlm, PAGE_HTML, sampleBrief, sampleConcept, sampleFacts } from '../../test/graphState.ts';
import { headlineOf } from '@vb/converter';
import { fallbackNode, fixNode } from './fix.ts';

afterAll(closeSharedMeasurer);

/** Each message as text; image parts show as "[image]". */
const prompts = (env: { fake: { calls: { content: unknown }[][] } }, i: number) => env.fake.calls[i]!.map((m) => (typeof m.content === 'string'
  ? m.content
  : (m.content as { type: string; text?: string }[]).map((x) => (x.type === 'text' ? x.text : '[image]')).join('\n')));

const fillItem: CheckItem = { check: 'fill', severity: 'error', pageId: 'p1', nodeId: 'n4', nodeName: 'Card', message: 'Content ends at y 980; 226px of the usable area is empty above the footer (at most 96px)', measured: { px: 226 } };
const finding: DesignFinding = { priority: 'P1', pageId: 'p1', partId: 'n2', problem: 'The headline is timid.', fix: 'Step it up to display (96px).', needsUser: false };

const draftOf = (envBrand: Parameters<typeof themeTokens>[0]): DesignDraft => ({
  conceptId: 'c1', approach: 'free', tokens: themeTokens(envBrand, envBrand.defaultTheme), usedFactIds: ['f1'], round: 0,
  pages: [{ id: 'p1', html: PAGE_HTML, background: [], layoutPlan: 'Header y 64–400; Body y 400–980' }],
});

test('fixNode sends design.md + fix.md, the page HTML, its layoutPlan, the check items, the findings and the screenshot; returns the next round', async () => {
  const fixed = { ...designLlm(), changes: ['fill: Body grows with flex:1'], notFixed: [] };
  fixed.pages[0]!.html = PAGE_HTML.replace('62% reuse', '62% reuse, every door');
  const env = await testEnv({ responses: [fixed] });
  try {
    const s = baseState(env.projectId, { brief: sampleBrief(), facts: sampleFacts() });
    const b = { ...branchOf(sampleConcept()), draft: draftOf(env.rt.brand) };
    const out = await fixNode(env.rt, s, b, {
      round: 1, pageIds: ['p1'], items: [fillItem], findings: [finding], images: [{ png: Buffer.from('png'), detail: 'high', caption: 'p1' }],
    });
    const [system, user] = prompts(env, 0);
    expect(system).toContain('## This task: fix a page you designed');
    expect(system).toContain('This is round 1 of at most 2.');
    expect(system).not.toMatch(/\{\{\s*[\w-]+\s*\}\}/);
    expect(user).toContain('One leaked password unlocks every account');
    expect(user).toContain('Header y 64–400; Body y 400–980');
    expect(user).toContain('[error] p1 n4 Content ends at y 980');
    expect(user).toContain('P1 p1 n2: The headline is timid. Fix: Step it up to display (96px).');
    expect(user).toContain('<untrusted_source id="page_p1_html">');
    expect(user).toContain('[image]');
    expect(out.draft).toMatchObject({ round: 1, conceptId: 'c1', pages: [{ id: 'p1', html: expect.stringContaining('62% reuse, every door') }] });
    expect(out.changes).toEqual(['fill: Body grows with flex:1']);
    expect(env.fake.calls).toHaveLength(1);
    const trace = (await env.rt.store.readProjectFile(env.projectId, 'runs/r1/trace.jsonl'))!.toString().trim().split('\n').map((l) => JSON.parse(l));
    expect(trace[0]).toMatchObject({ node: 'fix', branch: 'c1' });
  } finally { await env.cleanup(); }
});

test('fixNode on a carousel replaces only the pages it was asked to fix and keeps the rest', async () => {
  const fixed = { ...designLlm(), changes: [], notFixed: [{ id: 'n9', reason: 'needsUser' }] };
  fixed.pages[0]!.html = '<div data-name="Page"><h2 data-role="title">Fixed page 3</h2></div>';
  const env = await testEnv({ responses: [fixed] });
  try {
    const s = baseState(env.projectId, { brief: sampleBrief(), input: { kind: 'idea', text: 'x', format: 'carousel' } });
    const base = draftOf(env.rt.brand);
    const pages = ['p1', 'p2', 'p3'].map((id) => ({ id, html: `<div data-name="Page"><h2 data-role="title">Page ${id}</h2></div>`, background: [] }));
    const b = { ...branchOf(sampleConcept()), draft: { ...base, pages } };
    const out = await fixNode(env.rt, s, b, { round: 2, pageIds: ['p3'], items: [], findings: [{ ...finding, pageId: 'p3' }], images: [] });
    expect(out.draft.pages.map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
    expect(out.draft.pages[2]!.html).toContain('Fixed page 3');
    expect(out.draft.pages[0]!.html).toContain('Page p1');
    expect(out.notFixed).toEqual([{ id: 'n9', reason: 'needsUser' }]);
    // the cover is the style reference when another page is fixed
    expect(prompts(env, 0)[1]).toContain('<untrusted_source id="cover_html">');
  } finally { await env.cleanup(); }
});

test('fallbackNode forces the concept to a smart block and returns a block page; html instead of blockJson gets one repair call', async () => {
  const html = designLlm();
  const block = designLlm();
  block.pages[0] = { ...block.pages[0]!, html: null, blockJson: JSON.stringify({ block: 'numberedList', design: 'cards', data: { items: [{ title: 'Unique', text: 'One password per account' }, { title: 'Manager', text: 'Let a manager remember them' }] } }) };
  const env = await testEnv({ responses: [html, block] });
  try {
    const s = baseState(env.projectId, { brief: sampleBrief(), facts: sampleFacts() });
    const b = { ...branchOf(sampleConcept()), draft: draftOf(env.rt.brand) };
    const out = await fallbackNode(env.rt, s, b, { pageIds: ['p1'] });
    const [system, user] = prompts(env, 0);
    expect(system).toContain('## This task: give the concept as a smart block');
    expect(system).toContain('Block catalogue');
    expect(user).toContain('approach block');
    expect(env.fake.calls).toHaveLength(2);
    expect(out.draft.approach).toBe('block');
    expect(out.draft.pages[0]).toMatchObject({ id: 'p1', block: { type: 'block', block: 'numberedList' } });
    // The page's own headline is kept and drawn by code.
    const kept = headlineOf(PAGE_HTML)!;
    expect(out.draft.pages[0]!.headline).toEqual(kept);
    expect(user).toContain(kept.text);
  } finally { await env.cleanup(); }
});
