import { afterAll, expect, test } from 'vitest';
import { closeSharedMeasurer, testEnv } from '../../test/helpers.ts';
import { baseState, branchOf, designLlm, PAGE_HTML, sampleBrief, sampleConcept, sampleDirection, sampleFacts } from '../../test/graphState.ts';
import { convertNode } from './convert.ts';
import { blockJsonProblem, designNode, normaliseBlockJson, toBackground, toBlockNode } from './design.ts';

afterAll(closeSharedMeasurer);

const prompts = (env: { fake: { calls: { content: unknown }[][] } }, i: number) => env.fake.calls[i]!.map((m) => String(m.content));

test('prompt puts the fixed rules before the per-run brief', async () => {
  const env = await testEnv({ responses: [designLlm(), designLlm()] });
  try {
    const s = baseState(env.projectId, { brief: sampleBrief(), facts: sampleFacts(), answer: 'I got locked out in 2025' });
    const out = await designNode(env.rt, s, branchOf(sampleConcept()));
    const [system, user] = prompts(env, 0);
    // SYSTEM-CHANGES §3, vb4 P1.4, P2.2, P2.3: what every call shares (design.md v4 with the avoid-list and the design
    // skill, the short allow-list, the brand kit), then this post's own parts (platform, the concept's theme, block line)
    const order = ['data-name="Page"', '## The current tells of generated design', '# Designing a social post', '## Allowed markup', '## Brand kit', env.rt.brand.fonts.heading.family, '## This post', 'Platform: LinkedIn', 'Colour tokens (theme "night"'].map((t) => system!.indexOf(t));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(system).toContain('Platform: LinkedIn');
    expect(system).toContain('Readers are professionals scrolling a feed.');
    // a free concept gets one line instead of the block catalogue
    expect(system).toContain('This concept uses no smart block.');
    expect(system).not.toContain('Block catalogue');
    // no example by default (vb4 P2.2)
    expect(system).not.toContain('<untrusted_source id="example_');
    expect(system).not.toMatch(/\{\{\s*[\w-]+\s*\}\}/);
    expect(system).not.toContain('One leaked password');
    expect(user).toContain('One leaked password unlocks every account');
    expect(user).toContain('f1: 62% reuse passwords');
    expect(user).not.toContain('f2: 70%');   // not approved
    expect(user).toContain('I got locked out in 2025');
    expect(user).toContain('One key opens every door you own');
    // the v3 brief and concept fields reach the designer
    expect(user).toContain('Content shape: opinion.');
    expect(user).toContain('Hook options: "One key, every door" (reuse)');
    expect(user).toContain('Headline: "One key opens every door"');
    // the whole art direction reaches the designer (vb4 P2.1)
    expect(user).toContain('Direction: family type-poster, theme night, material type.');
    expect(user).toContain('Type: one statement at hero size, nothing else bold');
    expect(user).toContain('Wireframe:\n  ONE KEY\n  OPENS EVERY\n  DOOR');
    expect(user).toContain('Bold move: A brass key and a row of doors');
    expect(user).toContain('Avoid: no cards, no accent word');
    expect(user).not.toContain('archetype');
    // a second run with another brief sends the identical system prompt (cacheable)
    await designNode(env.rt, baseState(env.projectId, { brief: sampleBrief({ coreMessage: 'Other message' }) }), branchOf(sampleConcept({ id: 'c2' })));
    expect(prompts(env, 1)[0]).toBe(system);

    expect(out.draft).toMatchObject({
      conceptId: 'c1', approach: 'free', round: 0, usedFactIds: ['f1'],
      pages: [{ id: 'p1', html: PAGE_HTML, background: [{ type: 'gradient', angle: 160, from: '$bg', to: '$bg-dark' }] }],
    });
    expect(out.draft.tokens['bg']).toBe(env.rt.brand.themes[env.rt.brand.defaultTheme]!['bg']);
    expect(out.draft.theme).toBe('night');
    expect((await env.rt.store.readProjectFile(env.projectId, 'concepts/c1/design.html'))!.toString('utf8')).toBe(PAGE_HTML);
    // layoutPlan is kept on the draft page and in the concept folder, not in the design JSON
    expect(out.draft.pages[0]!.layoutPlan).toContain('Header y 64–400');
    expect((await env.rt.store.readProjectFile(env.projectId, 'concepts/c1/layout-plan.md'))!.toString('utf8')).toContain('## p1\nHeader y 64–400');
  } finally { await env.cleanup(); }
});

test('carousel design asks for the cover only and stores pagePlan', async () => {
  const two = designLlm();
  two.pages.push({ ...two.pages[0]!, role: 'content' });
  const env = await testEnv({ responses: [two] });
  try {
    const plan = [{ role: 'cover' as const, message: 'Reuse is a skeleton key' }, { role: 'content' as const, message: 'Step one' }, { role: 'closing' as const, message: 'Use a manager' }];
    const s = baseState(env.projectId, { input: { kind: 'notes', text: 'n', format: 'carousel', pages: 3 }, brief: sampleBrief({ format: 'carousel', pages: 3 }) });
    const out = await designNode(env.rt, s, branchOf(sampleConcept({ pages: plan })));
    expect(prompts(env, 0)[1]).toContain('cover only');
    expect(prompts(env, 0)[1]).toContain('Reuse is a skeleton key');
    expect(out.draft.pages).toHaveLength(1);
    expect(out.draft.pagePlan).toEqual(plan);
  } finally { await env.cleanup(); }
});

test('invalid blockJson triggers repair with the block validation message', async () => {
  const bad = designLlm({ pages: [{ role: 'cover', html: null, layoutPlan: 'plan', footerNote: null, blockJson: JSON.stringify({ block: 'bigStat', design: 'plain', data: { nope: 1 } }), background: [] }] });
  const goodData = { value: '62%', label: 'reuse passwords', icon: null };
  const good = designLlm({ pages: [{ role: 'cover', html: null, layoutPlan: 'plan', footerNote: null, blockJson: JSON.stringify({ block: 'bigStat', design: 'plain', data: goodData }), background: [] }] });
  const env = await testEnv({ responses: [bad, good] });
  try {
    const out = await designNode(env.rt, baseState(env.projectId, { brief: sampleBrief(), facts: sampleFacts() }), branchOf(sampleConcept({ approach: 'block', block: 'bigStat' })));
    const repair = prompts(env, 1)[1]!;
    expect(repair).toContain('Your previous output was invalid');
    expect(repair).toMatch(/bigStat/);
    expect(out.draft.approach).toBe('block');
    expect(out.draft.pages[0]!.block).toMatchObject({ type: 'block', block: 'bigStat', design: 'plain', data: goodData });
    expect(out.draft.pages[0]!.html).toBeUndefined();
  } finally { await env.cleanup(); }
});

test('blockJson list items without ids get ids; the prompt shows example data per block', async () => {
  const data = { before: { title: 'Before', points: [{ text: 'One password' }] }, after: { title: 'After', points: [{ text: 'A manager' }, { id: 'x', text: 'Unique logins' }] } };
  const env = await testEnv({ responses: [designLlm({ pages: [{ role: 'cover', html: null, layoutPlan: 'plan', footerNote: null, blockJson: JSON.stringify({ block: 'beforeAfter', design: 'twoPanels', data }), background: [] }] })] });
  try {
    const out = await designNode(env.rt, baseState(env.projectId, { brief: sampleBrief() }), branchOf(sampleConcept({ approach: 'block', block: 'beforeAfter' })));
    expect(env.fake.calls).toHaveLength(1);
    const block = out.draft.pages[0]!.block!.data as { before: { points: { id: string }[] }; after: { points: { id: string }[] } };
    expect(block.before.points.map((p) => p.id)).toEqual(['i1']);
    expect(block.after.points.map((p) => p.id)).toEqual(['i2', 'x']);
    expect(String(env.fake.calls[0]![0]!.content)).toMatch(/beforeAfter[^\n]*\n\s*Example: \{"block":"beforeAfter"/);
  } finally { await env.cleanup(); }
});

test('"null" and empty strings in html or blockJson count as null', async () => {
  const env = await testEnv({ responses: [designLlm({ pages: [{ role: 'cover', html: PAGE_HTML, layoutPlan: 'plan', footerNote: null, blockJson: 'null', background: [] }] }), designLlm({ pages: [{ role: 'cover', html: ' ', layoutPlan: 'plan', footerNote: null, blockJson: JSON.stringify({ block: 'bigStat', design: 'plain', data: { value: '62%', label: 'reuse', icon: null } }), background: [] }] })] });
  try {
    const a = await designNode(env.rt, baseState(env.projectId, { brief: sampleBrief() }), branchOf(sampleConcept()));
    expect(a.draft.pages[0]).toMatchObject({ html: PAGE_HTML });
    expect(a.draft.pages[0]!.block).toBeUndefined();
    const b = await designNode(env.rt, baseState(env.projectId, { brief: sampleBrief() }), branchOf(sampleConcept()));
    expect(b.draft.pages[0]!.block!.block).toBe('bigStat');
    expect(env.fake.calls).toHaveLength(2);
  } finally { await env.cleanup(); }
});

test('a page with html and stray prose in blockJson (not a JSON object) uses the html, with no repair call (live S1)', async () => {
  const env = await testEnv({ responses: [designLlm({ pages: [{ role: 'cover', html: PAGE_HTML, layoutPlan: 'plan', footerNote: null, blockJson: 'background × many facts? stroke unfilled path', background: [] }] })] });
  try {
    const out = await designNode(env.rt, baseState(env.projectId, { brief: sampleBrief() }), branchOf(sampleConcept()));
    expect(env.fake.calls).toHaveLength(1);
    expect(out.draft.pages[0]).toMatchObject({ html: PAGE_HTML });
    expect(out.draft.pages[0]!.block).toBeUndefined();
  } finally { await env.cleanup(); }
});

test('a page whose background is missing or nonsense gets the theme background, never white (live run 2026-12-20)', () => {
  const layer = { type: 'solid' as const, color: ':null', angle: null, from: null, to: null, gap: null, opacity: null, asset: null, focus: null };
  const bg = { type: 'solid', color: '$bg' };
  expect(toBackground([])).toEqual([bg]);
  expect(toBackground([layer])).toEqual([bg]);
  expect(toBackground([{ ...layer, type: 'dots', color: '$accent', gap: 24, opacity: 0.2 }])).toEqual([bg, expect.objectContaining({ type: 'dots' })]);
  expect(toBackground([{ ...layer, color: '$panel' }])).toEqual([{ type: 'solid', color: '$panel' }]);
  // an image layer keeps its asset; its focus defaults to the centre (vb4 P3.3)
  expect(toBackground([{ ...layer, type: 'image', asset: 'a1', focus: '0.2, 3' }])).toEqual([{ type: 'image', asset: 'a1', focus: { x: 0.2, y: 1 } }]);
  expect(toBackground([{ ...layer, type: 'image', asset: 'a1' }])).toEqual([{ type: 'image', asset: 'a1', focus: { x: 0.5, y: 0.5 } }]);
  expect(toBackground([{ ...layer, type: 'image' }])).toEqual([bg]);
});

test('a block field that may be null and was left out is null, not a reason to fail (live run 2026-12-20)', () => {
  const json = normaliseBlockJson(JSON.stringify({ block: 'bigStat', design: 'plain', data: { value: 'A WEEK', label: 'saved per new hire' } }));
  expect(JSON.parse(json).data.icon).toBeNull();
  expect(blockJsonProblem(json)).toBeNull();
  expect(blockJsonProblem(normaliseBlockJson(JSON.stringify({ block: 'bigStat', design: 'plain', data: { value: 'A WEEK' } })))).toMatch(/label/);
});

test('a light concept gets the light theme\'s tokens on its draft, and the converted design records the theme (vb4 P2.3)', async () => {
  const env = await testEnv({ responses: [designLlm()] });
  try {
    const s = baseState(env.projectId, { brief: sampleBrief(), facts: sampleFacts() });
    const b = branchOf(sampleConcept({ direction: sampleDirection({ theme: 'light' }) }));
    const out = await designNode(env.rt, s, b);
    expect(out.draft.theme).toBe('light');
    expect(out.draft.tokens['bg']).toBe(env.rt.brand.themes['light']!['bg']);
    const converted = await convertNode(env.rt, s, { ...b, draft: out.draft });
    expect(converted.design!.theme).toBe('light');
    expect(converted.design!.tokens['bg']).toBe(env.rt.brand.themes['light']!['bg']);
  } finally { await env.cleanup(); }
}, 60000);

test('a block palette given as colours instead of a name is dropped, and the block takes the brand palette (saved answer, live run 2026-12-20)', () => {
  const answer = {
    block: 'numberedList', design: 'cards', palette: { background: '$bg', text: '$ink', accent: '$accent', panel: '$panel' } as unknown,
    data: { items: [
      { id: 'seams', title: 'Start with the seams, not the services.', text: 'We mapped which modules changed together before drawing any boundaries.' },
      { id: 'tracing', title: 'Add tracing before you split.', text: 'Without it, our first incident took 6 hours to find.' },
    ] },
  };
  const node = toBlockNode(JSON.stringify(answer));
  expect(node).toMatchObject({ block: 'numberedList', design: 'cards', data: answer.data });
  expect(node).not.toHaveProperty('palette');
  for (const palette of [null, ['$accent'], 3, '']) expect(toBlockNode(JSON.stringify({ ...answer, palette }))).not.toHaveProperty('palette');
  expect(toBlockNode(JSON.stringify({ ...answer, palette: 'warm' }))).toMatchObject({ palette: 'warm' });
});
