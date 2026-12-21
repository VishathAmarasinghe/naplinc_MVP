import type { BaseMessage } from '@langchain/core/messages';
import { expect, test } from 'vitest';
import type { RunEvent } from '@vb/schema';
import { fakeMeasurer } from '../../test/fakeMeasurer.ts';
import { baseState, designLlm, PAGE_HTML, sampleBrief, sampleConcept, sampleFacts } from '../../test/graphState.ts';
import { testEnv } from '../../test/helpers.ts';
import { RunBudget } from '../models/budget.ts';
import type { FakeResponse } from '../models/fake.ts';
import { readTrace } from '../trace/trace.ts';
import { COST_CAP_NOTE, runBranch } from './branch.ts';

const all = (m: BaseMessage[]) => m.map((x) => (typeof x.content === 'string' ? x.content : JSON.stringify(x.content))).join('\n');
const scores = (v: number) => ({ hierarchy: v, focus: v, balance: v, typography: v, spacing: v, polish: v });
const pass = { scores: scores(4), findings: [], summary: 'Clean.' };
const fail = { scores: { ...scores(4), balance: 2 }, findings: [{ priority: 'P1', pageId: 'p1', partId: null, problem: 'Empty band below the cards.', fix: 'Give the Body flex:1.', needsUser: false }], summary: 'Content stops early.' };
const fixed = () => ({ ...designLlm(), changes: ['P1: Body grows'], notFixed: [] });
const block = () => {
  const d = designLlm();
  d.pages[0] = { ...d.pages[0]!, html: null, blockJson: JSON.stringify({ block: 'numberedList', design: 'cards', data: { items: [{ title: 'Unique', text: 'One password per account' }, { title: 'Manager', text: 'Let a manager remember them' }] } }) };
  return d;
};

type Kind = 'design' | 'revise' | 'review' | 'fix' | 'fallback';
const kindOf = (m: BaseMessage[]): Kind | null => {
  const t = all(m);
  if (t.includes('## This task: look at your page and make it better')) return 'revise';
  if (t.includes('## This task: fix a page you designed')) return 'fix';
  if (t.includes('## This task: give the concept as a smart block')) return 'fallback';
  if (t.includes('Mode: generation')) return 'review';
  if (t.includes('Design this single post') || t.includes('Design the cover only')) return 'design';
  return null;
};

/** The self-critique's answers (vb4 P2.6): nothing to change, or a revised page. */
const keep = { critique: ['Nothing a designer would change.'], verdict: 'keep', pages: [], usedFactIds: [] };
const revised = (html: string) => ({ critique: ['The headline should carry the page.'], verdict: 'revise', pages: designLlm({ pages: [{ ...designLlm().pages[0]!, html }] }).pages, usedFactIds: ['f1'] });

/** Each kind of call answers from its own list, in order; an empty list throws (a model that is down). */
async function run(script: Partial<Record<Kind, (FakeResponse | Error)[]>>, budget = new RunBudget(1), brief = sampleBrief(), measurer = fakeMeasurer(), format: 'single' | 'carousel' = 'single') {
  const lists = { design: [designLlm()], revise: [keep], fix: [], fallback: [], review: [], ...script } as Record<Kind, (FakeResponse | Error)[]>;
  const calls: Kind[] = [];
  const seen: Partial<Record<Kind, BaseMessage[]>> = {};
  const env = await testEnv({
    measurer,
    route: (m) => {
      const k = kindOf(m);
      if (!k) return undefined;
      calls.push(k);
      seen[k] = m;
      return lists[k].shift() ?? new Error(`no ${k} answer`);
    },
  });
  const events: RunEvent[] = [];
  const s = baseState(env.projectId, { ...(format === 'carousel' ? { input: { kind: 'idea' as const, text: 'x', format } } : {}), brief, facts: sampleFacts(), concepts: [sampleConcept()] });
  const out = await runBranch(env.rt, s, 'c1', (e) => events.push(e), budget);
  return { env, b: out.branches!['c1']!, costs: out.costs ?? [], events, calls, seen };
}

const file = async (env: Awaited<ReturnType<typeof testEnv>>, path: string) => (await env.rt.store.readProjectFile(env.projectId, path))?.toString('utf8') ?? null;

test('a first draft that passes review is ready after one review, with no fix', async () => {
  const { env, b, events, calls, costs } = await run({ review: [pass] });
  try {
    expect(b).toMatchObject({ status: 'ready', rounds: 0 });
    expect(calls).toEqual(['design', 'revise', 'review']);
    expect(events.filter((e) => e.type === 'review_done')).toEqual([{ type: 'review_done', branch: 'c1', round: 0, passed: true, scores: scores(4) }]);
    expect(costs.map((c) => c.node)).toEqual(['design', 'revise', 'visual_review']);
    expect(JSON.parse((await file(env, 'concepts/c1/rounds/0/review.json'))!)).toMatchObject({ passed: true });
    expect(await file(env, 'concepts/c1/rounds/0/checks.json')).not.toBeNull();
    expect(await file(env, 'concepts/c1/rounds/0/design.html')).not.toBeNull();
    expect(events.some((e) => e.type === 'concept_ready')).toBe(true);
    expect(b).not.toHaveProperty('best');
  } finally { await env.cleanup(); }
});

test('a failed review goes to a fix round; passing after it is ready_after_fix (round 1 kept on disk)', async () => {
  const { env, b, events, calls } = await run({ review: [fail, pass], fix: [fixed()] });
  try {
    expect(b).toMatchObject({ status: 'ready_after_fix', rounds: 1 });
    expect(calls).toEqual(['design', 'revise', 'review', 'fix', 'review']);
    expect(events.filter((e) => e.type === 'fix_started')).toEqual([{ type: 'fix_started', branch: 'c1', round: 1 }]);
    expect(events.filter((e) => e.type === 'step_started').map((e) => (e as { label: string }).label)).toEqual(
      ['Designing', 'Converting', 'Checking', 'Looking again at concept 1', 'Reviewing concept 1', 'Fixing concept 1, round 1', 'Converting', 'Checking', 'Reviewing concept 1'],
    );
    expect(JSON.parse((await file(env, 'concepts/c1/rounds/0/review.json'))!)).toMatchObject({ passed: false });
    expect(JSON.parse((await file(env, 'concepts/c1/rounds/1/review.json'))!)).toMatchObject({ passed: true });
  } finally { await env.cleanup(); }
});

test('the self-critique takes the place of fix round 1: then one failed fix round leads to the smart-block fallback; passing then is status fallback', async () => {
  const { env, b, calls } = await run({ review: [fail, fail, pass], fix: [fixed()], fallback: [block()] });
  try {
    expect(calls).toEqual(['design', 'revise', 'review', 'fix', 'review', 'fallback', 'review']);
    expect(b).toMatchObject({ status: 'fallback', rounds: 1, fellBack: true });
    expect(b.design!.pages[0]!.root).toMatchObject({ children: expect.arrayContaining([expect.objectContaining({ type: 'block', block: 'numberedList' })]) });
  } finally { await env.cleanup(); }
});

test('a carousel gets a second fix round instead of the smart-block fallback, then ends on its best round (vb4 P7.1)', async () => {
  const { env, b, calls } = await run({ review: [fail, fail, fail], fix: [fixed(), fixed()], fallback: [block()] }, undefined, undefined, undefined, 'carousel');
  try {
    expect(calls).toEqual(['design', 'revise', 'review', 'fix', 'review', 'fix', 'review']);
    expect(b).toMatchObject({ status: 'needs_fix', rounds: 2 });
    expect(b.design!.pages[0]!.root).not.toMatchObject({ children: expect.arrayContaining([expect.objectContaining({ type: 'block' })]) });
  } finally { await env.cleanup(); }
});

test('a fallback that fails its review too ends as needs_fix with the best round shown', async () => {
  const { env, b, calls } = await run({ review: [fail, fail, fail], fix: [fixed()], fallback: [block()] });
  try {
    expect(calls.filter((c) => c === 'review')).toHaveLength(3);
    expect(b.status).toBe('needs_fix');
    expect(b.design).toBeDefined();
  } finally { await env.cleanup(); }
});

test('a fallback with no fewer errors and lower scores does not replace the better round (live run 2026-12-20)', async () => {
  const worse = { ...fail, scores: { ...scores(3), balance: 1 } };
  const { env, b } = await run({ review: [fail, fail, worse], fix: [fixed()], fallback: [block()] });
  try {
    expect(b.status).toBe('needs_fix');
    expect(b.draft!.pages[0]!.html).not.toBeNull();
    expect(JSON.stringify(b.design)).not.toContain('numberedList');
  } finally { await env.cleanup(); }
});

test('a review that cannot run leaves the decision to the measured checks', async () => {
  const { env, b, events } = await run({ review: [] });
  try {
    expect(b.status).toBe('ready');
    expect(events.find((e) => e.type === 'review_done')).toEqual({ type: 'review_done', branch: 'c1', round: 0, passed: true });
  } finally { await env.cleanup(); }
});

test('a fix round that throws stops the loop on the best round: needs_fix, with the reason', async () => {
  const { env, b } = await run({ review: [fail], fix: [new Error('model exploded')] });
  try {
    expect(b.status).toBe('needs_fix');
    expect(b.reason).toMatch(/fix round 1 failed: model exploded/);
    expect(b.design).toBeDefined();
  } finally { await env.cleanup(); }
});

test('the cost cap reached before a fix stops fixing and shows the best round so far', async () => {
  // The cap is hit by the design call itself: the review call is refused before it is made.
  const { env, b, calls } = await run({ review: [fail] }, new RunBudget(0.000001));
  try {
    expect(calls).toEqual(['design']);
    expect(b.reason).toContain(COST_CAP_NOTE);
    // never reviewed and its checks passed: shown as ready
    expect(b.status).toBe('ready');
  } finally { await env.cleanup(); }
});

// vb4 P2.6: the designer looks at its own render once, before the review. With the fake measurer nothing is measured, so
// the errors come from must-include terms (checked on the design's words).
const twoTerms = () => sampleBrief({ mustInclude: ['reuse', 'vault'] });
const PAGE = (words: string) => `<div data-name="Page" style="position:relative;width:1080px;height:1350px;padding:64px 64px 144px"><h1 data-name="Headline" data-role="headline" style="font-size:96px">${words}</h1></div>`;

test('self-critique: a revised page with fewer measured errors is kept (one error → none)', async () => {
  const { env, b, calls, seen } = await run({ revise: [revised(PAGE('Never reuse one vault key'))], review: [pass] }, undefined, twoTerms());
  try {
    expect(calls).toEqual(['design', 'revise', 'review']);
    expect(b.status).toBe('ready');
    expect(b.draft!.pages[0]!.html).toContain('vault');
    expect(b.reports.at(-1)!.passed).toBe(true);
    expect(b.revise).toMatchObject({ verdict: 'revise', kept: true, errorsBefore: 1, errorsAfter: 0 });
    const saved = JSON.parse((await file(env, 'concepts/c1/revise.json'))!);
    expect(saved).toMatchObject({ verdict: 'revise', kept: true, critique: ['The headline should carry the page.'] });
    // what the designer was shown: its page, the plan, the measured problems, the direction and a screenshot
    const text = all(seen.revise!);
    for (const part of ['Page p1: current HTML', 'Page p1: your layoutPlan', 'Must-include \\"vault\\" is not on the page', 'Bold move: A brass key and a row of doors', 'Screenshot below: p1']) expect(text).toContain(part);
    expect(JSON.stringify(seen.revise!.at(-1)!.content)).toContain('image_url');
  } finally { await env.cleanup(); }
});

test('self-critique: a revised page with more measured errors is discarded and the original kept', async () => {
  const { env, b, calls } = await run({ revise: [revised(PAGE('One key for every door'))], review: [pass] }, undefined, twoTerms());
  try {
    // the original's error fails the review in code; the one fix round left has no answer here
    expect(calls).toEqual(['design', 'revise', 'review', 'fix']);
    expect(b.draft!.pages[0]!.html).toBe(PAGE_HTML);
    expect(b.reports.at(-1)!.items.filter((i) => i.check === 'mustInclude').map((i) => i.message)).toEqual(['Must-include "vault" is not on the page']);
    expect(b.revise).toMatchObject({ verdict: 'revise', kept: false, errorsBefore: 1, errorsAfter: 2 });
    expect(b.status).toBe('needs_fix');
  } finally { await env.cleanup(); }
});

test('self-critique: "keep" goes straight to the review, without converting again', async () => {
  const { env, b, events } = await run({ review: [pass] });
  try {
    expect(b.revise).toMatchObject({ verdict: 'keep', kept: false });
    expect(events.filter((e) => e.type === 'step_started').map((e) => (e as { node: string }).node)).toEqual(['design', 'convert', 'check', 'revise', 'visual_review']);
  } finally { await env.cleanup(); }
});

test('self-critique: a call that fails keeps the original and leaves both fix rounds', async () => {
  const { env, b, calls } = await run({ revise: [new Error('model down')], review: [fail, fail, pass], fix: [fixed(), fixed()] });
  try {
    expect(calls).toEqual(['design', 'revise', 'review', 'fix', 'review', 'fix', 'review']);
    expect(b).toMatchObject({ status: 'ready_after_fix', rounds: 2 });
    expect(b.revise).toMatchObject({ verdict: 'failed' });
  } finally { await env.cleanup(); }
});

test('self-critique: a revised page that cannot be converted is dropped; the original goes on to the review', async () => {
  // The converter's round trip screenshots the model's HTML: this measurer fails on the revised page only.
  const base = fakeMeasurer();
  const breaking = { ...base, screenshot: async (html: string) => { if (html.includes('Unconvertible')) throw new Error('renderer crashed'); return base.screenshot(html); } };
  const { env, b, calls, events } = await run({ revise: [revised(PAGE('Unconvertible headline'))], review: [pass] }, undefined, sampleBrief(), breaking);
  try {
    expect(calls).toEqual(['design', 'revise', 'review']);
    expect(b.status).toBe('ready');
    expect(b.draft!.pages[0]!.html).toBe(PAGE_HTML);
    expect(b.revise).toMatchObject({ verdict: 'revise', kept: false, reason: expect.stringContaining('could not be converted') });
    expect(events.filter((e) => e.type === 'step_started').map((e) => (e as { node: string }).node)).toEqual(['design', 'convert', 'check', 'revise', 'convert', 'visual_review']);
    expect(events.filter((e) => e.type === 'review_done')).toEqual([expect.objectContaining({ round: 0, passed: true })]);
  } finally { await env.cleanup(); }
});

// Phase 0 of docs/two-agent-plan.md: 23 saved runs reported less than their trace says they paid.
const round = (v: number) => Math.round(v * 1e6) / 1e6;
async function expectCostsMatchTrace({ env, costs }: Awaited<ReturnType<typeof run>>, calls: number) {
  const paid = (await readTrace(env.rt.store, env.projectId, 'r1')).filter((t) => t.usd > 0);
  expect(paid).toHaveLength(calls);
  expect(costs).toHaveLength(calls);
  expect(round(costs.reduce((t, c) => t + c.usd, 0))).toBe(round(paid.reduce((t, c) => t + c.usd, 0)));
}
const invalid = () => ({ nonsense: true });

test('calls whose answer stays invalid are in the branch\'s costs: self-critique, review and fix', async () => {
  const r = await run({ revise: [invalid(), invalid()], review: [fail], fix: [invalid(), invalid()] });
  try {
    expect(r.b).toMatchObject({ status: 'needs_fix', reason: expect.stringMatching(/fix round 1 failed/) });
    await expectCostsMatchTrace(r, 6);
    expect(r.events.find((e) => e.type === 'step_done' && e.node === 'fix')).toMatchObject({ usd: round(r.costs.filter((c) => c.node === 'fix').reduce((t, c) => t + c.usd, 0)) });
  } finally { await r.env.cleanup(); }
});

test('a branch that fails on its first design still reports what the design cost', async () => {
  const r = await run({ design: [invalid(), invalid()] });
  try {
    expect(r.b.status).toBe('failed');
    await expectCostsMatchTrace(r, 2);
  } finally { await r.env.cleanup(); }
});

test('a fallback whose palette is an object becomes the block (it used to end the branch, unpaid)', async () => {
  const answer = block();
  const json = JSON.parse(answer.pages[0]!.blockJson!) as object;
  answer.pages[0]!.blockJson = JSON.stringify({ ...json, palette: { background: '$bg', ink: '$ink', accent: '$accent' } });
  const r = await run({ review: [fail, fail, pass], fix: [fixed()], fallback: [answer] });
  try {
    expect(r.b).toMatchObject({ status: 'fallback', fellBack: true });
    await expectCostsMatchTrace(r, 7);
  } finally { await r.env.cleanup(); }
});
