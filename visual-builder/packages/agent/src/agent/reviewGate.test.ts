import { HumanMessage } from '@langchain/core/messages';
import { afterAll, describe, expect, test } from 'vitest';
import type { RunEvent } from '@vb/schema';
import { closeSharedMeasurer, testEnv, type TestEnv } from '../../test/helpers.ts';
import { RunBudget } from '../models/budget.ts';
import { FakeToolTurn, type FakeResponse } from '../models/fake.ts';
import { runAgent, type AgentInput } from './runAgent.ts';

afterAll(closeSharedMeasurer);

const edit = (ops: unknown[], summary = 'Edit') => new FakeToolTurn([{ name: 'apply_edit', args: { summary, ops } }]);
const size = (id: string, px: number, summary = 'Edit') => edit([{ op: 'set', id, path: 'style.font-size', valueJson: `"${px}px"` }], summary);
const colour = (id: string, token: string) => edit([{ op: 'set', id, path: 'style.color', valueJson: `"$${token}"` }], 'Recolour');
const scores = (v: number) => ({ hierarchy: v, focus: v, balance: v, typography: v, spacing: v, polish: v });
const pass = { scores: scores(4), findings: [], summary: 'Looks finished.' };
const fail = { scores: scores(2), findings: [{ priority: 'P1', pageId: 'p1', partId: 'n2', problem: 'The title crowds the page.', fix: 'Use 56px.' }], summary: 'Crowded.' };

async function run(env: TestEnv, over: Partial<AgentInput> = {}) {
  const design = await env.rt.store.loadDesign(env.projectId);
  return runAgent(env.rt, {
    projectId: env.projectId, runId: 'r1', message: 'Make the title stand out more', format: 'carousel',
    selection: null, recentChat: [], lastCheckSummary: null, design, sink: { emit: (e) => env.events.push(e) }, budget: new RunBudget(1), ...over,
  });
}
const withEnv = async (responses: FakeResponse[], fn: (env: TestEnv) => Promise<void>) => {
  const env = await testEnv({ responses });
  try { await fn(env); } finally { await env.cleanup(); }
};
const reviews = (events: RunEvent[]) => events.filter((e): e is Extract<RunEvent, { type: 'design_review' }> => e.type === 'design_review');
const applied = (events: RunEvent[]) => events.find((e): e is Extract<RunEvent, { type: 'ops_applied' }> => e.type === 'ops_applied');

describe('review gate', () => {
  test('a colour change moves nothing: no design_review call, one model turn', () => withEnv([colour('n2', 'accent'), 'Recoloured the title.'], async (env) => {
    const r = await run(env, { message: 'Make the title orange' });
    expect(r).toMatchObject({ reply: 'Recoloured the title.', stopped: 'done' });
    expect(env.fake.calls).toHaveLength(2);
    expect(reviews(env.events)).toEqual([]);
    expect(env.events.some((e) => e.type === 'step_started' && e.node === 'design_review')).toBe(false);
  }), 60000);

  test('a size change that moves parts runs the review; pass ends the turn with the reply', () => withEnv([size('n2', 56), 'Made the title calmer.', pass], async (env) => {
    const r = await run(env);
    expect(r).toMatchObject({ reply: 'Made the title calmer.', stopped: 'done' });
    expect(env.fake.calls).toHaveLength(3);
    expect(reviews(env.events)).toEqual([expect.objectContaining({ round: 1, passed: true, summary: 'Looks finished.' })]);
    expect(env.events.find((e) => e.type === 'step_started' && e.node === 'design_review')).toMatchObject({ label: 'Reviewing the design' });
    expect(applied(env.events)!.polishFrom).toBeUndefined();
  }), 60000);

  test('review fails, agent polishes (centre title), second review passes: two design_review events, polishFrom = 1', () => withEnv([
    size('n2', 56, 'Calmer title'), 'Made the title calmer.', fail,
    edit([{ op: 'set', id: 'n2', path: 'style.text-align', valueJson: '"center"' }], 'Centre'), 'Made the title calmer and centred it.', pass,
  ], async (env) => {
    const r = await run(env);
    expect(r).toMatchObject({ reply: 'Made the title calmer and centred it.', stopped: 'done' });
    expect(reviews(env.events).map((e) => [e.round, e.passed])).toEqual([[1, false], [2, true]]);
    const polishMsg = env.fake.calls[3]!.at(-1) as HumanMessage;
    const parts = polishMsg.content as { type: string; text?: string }[];
    expect(parts.some((p) => p.type === 'image_url')).toBe(true);
    const text = parts.filter((p) => p.type === 'text').map((p) => p.text).join('\n');
    expect(text).toMatch(/^Design review round 1 did not pass/);
    expect(text).toContain('P1 p1 n2: The title crowds the page. Fix: Use 56px.');
    expect(text).toMatch(/keep the user's change and the text as it is/);
    const ev = applied(env.events)!;
    expect(ev.result.applied).toHaveLength(2);
    expect(ev.polishFrom).toBe(1);
    expect((await env.rt.store.readOpsLog(env.projectId)).at(-1)?.label).toBe('Calmer title');
  }), 60000);

  test('review fails after two polish rounds: final reply asked without tools after "Design review still open", stopped "done"', () => withEnv([
    size('n2', 56), 'First.', fail,
    colour('n9', 'accent'), 'Second.', fail,
    colour('n10', 'accent'), 'Third.', fail,
    'Calmer title; the page still feels crowded.',
  ], async (env) => {
    const r = await run(env);
    expect(r).toMatchObject({ reply: 'Calmer title; the page still feels crowded.', stopped: 'done' });
    expect(reviews(env.events).map((e) => e.round)).toEqual([1, 2, 3]);
    expect(env.fake.calls).toHaveLength(10);
    const last = env.fake.calls[9]!;
    expect(String(last.at(-1)!.content)).toMatch(/^Design review still open:/);
    expect(applied(env.events)!.polishFrom).toBe(1);
  }), 60000);

  test('a polish round that changes nothing ends with the agent\'s reply, without another review', () => withEnv([
    size('n2', 56), 'First.', fail, 'I left it: the title size is what you asked for.',
  ], async (env) => {
    const r = await run(env);
    expect(r).toMatchObject({ reply: 'I left it: the title size is what you asked for.', stopped: 'done' });
    expect(reviews(env.events)).toHaveLength(1);
    expect(applied(env.events)!.polishFrom).toBeUndefined();
  }), 60000);

  test('cost cap during the review: draft committed, reply ends with "The design review was skipped: cost cap reached."', () => withEnv([size('n2', 56), 'Made the title calmer.', pass], async (env) => {
    // Each fake call costs 2e-5 US$ at the cheap tier: two agent calls fit, the review is blocked.
    const r = await run(env, { budget: new RunBudget(0.00003) });
    expect(r.stopped).toBe('done');
    expect(r.reply).toBe('Made the title calmer.\n\nThe design review was skipped: cost cap reached.');
    expect(r.result?.applied).toHaveLength(1);
    expect(env.fake.calls).toHaveLength(2);
  }), 60000);

  test('a review that errors leaves the change in place and says the review did not run', () => withEnv([size('n2', 56), 'Made the title calmer.', { nonsense: true }, { still: 'bad' }], async (env) => {
    const r = await run(env);
    expect(r.reply).toBe('Made the title calmer.\n\nThe design review did not run.');
    expect(r.result?.applied).toHaveLength(1);
  }), 60000);
});
