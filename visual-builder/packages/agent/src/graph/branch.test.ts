import type { BaseMessage } from '@langchain/core/messages';
import { expect, test } from 'vitest';
import type { RunEvent } from '@vb/schema';
import { fakeMeasurer } from '../../test/fakeMeasurer.ts';
import { baseState, designLlm, sampleBrief, sampleConcept, sampleFacts } from '../../test/graphState.ts';
import { testEnv } from '../../test/helpers.ts';
import { RunBudget } from '../models/budget.ts';
import type { FakeResponse } from '../models/fake.ts';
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

type Kind = 'design' | 'review' | 'fix' | 'fallback';
const kindOf = (m: BaseMessage[]): Kind | null => {
  const t = all(m);
  if (t.includes('## This task: fix a page you designed')) return 'fix';
  if (t.includes('## This task: give the concept as a smart block')) return 'fallback';
  if (t.includes('Mode: generation')) return 'review';
  if (t.includes('Design this single post')) return 'design';
  return null;
};

/** Each kind of call answers from its own list, in order; an empty list throws (a model that is down). */
async function run(script: Partial<Record<Kind, (FakeResponse | Error)[]>>, budget = new RunBudget(1)) {
  const lists = { design: [designLlm()], fix: [], fallback: [], review: [], ...script } as Record<Kind, (FakeResponse | Error)[]>;
  const calls: Kind[] = [];
  const env = await testEnv({
    measurer: fakeMeasurer(),
    route: (m) => {
      const k = kindOf(m);
      if (!k) return undefined;
      calls.push(k);
      return lists[k].shift() ?? new Error(`no ${k} answer`);
    },
  });
  const events: RunEvent[] = [];
  const s = baseState(env.projectId, { brief: sampleBrief(), facts: sampleFacts(), concepts: [sampleConcept()] });
  const out = await runBranch(env.rt, s, 'c1', (e) => events.push(e), budget);
  return { env, b: out.branches!['c1']!, costs: out.costs ?? [], events, calls };
}

const file = async (env: Awaited<ReturnType<typeof testEnv>>, path: string) => (await env.rt.store.readProjectFile(env.projectId, path))?.toString('utf8') ?? null;

test('a first draft that passes review is ready after one review, with no fix', async () => {
  const { env, b, events, calls, costs } = await run({ review: [pass] });
  try {
    expect(b).toMatchObject({ status: 'ready', rounds: 0 });
    expect(calls).toEqual(['design', 'review']);
    expect(events.filter((e) => e.type === 'review_done')).toEqual([{ type: 'review_done', branch: 'c1', round: 0, passed: true, scores: scores(4) }]);
    expect(costs.map((c) => c.node)).toEqual(['design', 'visual_review']);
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
    expect(calls).toEqual(['design', 'review', 'fix', 'review']);
    expect(events.filter((e) => e.type === 'fix_started')).toEqual([{ type: 'fix_started', branch: 'c1', round: 1 }]);
    expect(events.filter((e) => e.type === 'step_started').map((e) => (e as { label: string }).label)).toEqual(
      ['Designing', 'Converting', 'Checking', 'Reviewing concept 1', 'Fixing concept 1, round 1', 'Converting', 'Checking', 'Reviewing concept 1'],
    );
    expect(JSON.parse((await file(env, 'concepts/c1/rounds/0/review.json'))!)).toMatchObject({ passed: false });
    expect(JSON.parse((await file(env, 'concepts/c1/rounds/1/review.json'))!)).toMatchObject({ passed: true });
  } finally { await env.cleanup(); }
});

test('two failed fix rounds lead to the smart-block fallback; passing then is status fallback', async () => {
  const { env, b, calls } = await run({ review: [fail, fail, fail, pass], fix: [fixed(), fixed()], fallback: [block()] });
  try {
    expect(calls).toEqual(['design', 'review', 'fix', 'review', 'fix', 'review', 'fallback', 'review']);
    expect(b).toMatchObject({ status: 'fallback', rounds: 2, fellBack: true });
    expect(b.design!.pages[0]!.root).toMatchObject({ children: expect.arrayContaining([expect.objectContaining({ type: 'block', block: 'numberedList' })]) });
  } finally { await env.cleanup(); }
});

test('a fallback that fails its review too ends as needs_fix with the best round shown', async () => {
  const { env, b, calls } = await run({ review: [fail, fail, fail, fail], fix: [fixed(), fixed()], fallback: [block()] });
  try {
    expect(calls.filter((c) => c === 'review')).toHaveLength(4);
    expect(b.status).toBe('needs_fix');
    expect(b.design).toBeDefined();
  } finally { await env.cleanup(); }
});

test('a fallback with no fewer errors and lower scores does not replace the better round (live run 2026-12-20)', async () => {
  const worse = { ...fail, scores: { ...scores(3), balance: 1 } };
  const { env, b } = await run({ review: [fail, fail, fail, worse], fix: [fixed(), fixed()], fallback: [block()] });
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
