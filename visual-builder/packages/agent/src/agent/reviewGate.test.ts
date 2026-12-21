import { HumanMessage } from '@langchain/core/messages';
import { afterAll, describe, expect, test } from 'vitest';
import type { RunEvent } from '@vb/schema';
import { apply } from '@vb/ops';
import { AGENT_KEEP_IMAGES, type CheckItem, type Design } from '@vb/schema';
import { cleanDesign, closeSharedMeasurer, fakeCallUsd, nodeById, testEnv, type TestEnv } from '../../test/helpers.ts';
import { RunBudget } from '../models/budget.ts';
import { FakeToolTurn, type FakeResponse } from '../models/fake.ts';
import { measuredProblems, namedProblems } from '../review/problems.ts';
import { fixHints } from './reviewGate.ts';
import { runAgent, type AgentInput } from './runAgent.ts';

afterAll(closeSharedMeasurer);

const edit = (ops: unknown[], summary = 'Edit') => new FakeToolTurn([{ name: 'apply_edit', args: { summary, ops } }]);
const size = (id: string, px: number, summary = 'Edit') => edit([{ op: 'set', id, path: 'style.font-size', valueJson: `"${px}px"` }], summary);
const colour = (id: string, token: string) => edit([{ op: 'set', id, path: 'style.color', valueJson: `"$${token}"` }], 'Recolour');
const scores = (v: number) => ({ hierarchy: v, focus: v, balance: v, typography: v, spacing: v, polish: v });
const pass = { scores: scores(4), findings: [], summary: 'Looks finished.' };
const needsYou = (v: number) => ({ scores: scores(v), findings: [{ priority: 'P0', pageId: 'p1', partId: 'n2', problem: 'The photo is missing.', fix: 'Upload the photo.', needsUser: true }], summary: 'The photo is missing.' });
const fail = { scores: scores(2), findings: [{ priority: 'P1', pageId: 'p1', partId: 'n2', problem: 'The title crowds the page.', fix: 'Use 56px.', needsUser: false }], summary: 'Crowded.' };

async function run(env: TestEnv, over: Partial<AgentInput> = {}) {
  const design = await env.rt.store.loadDesign(env.projectId);
  return runAgent(env.rt, {
    projectId: env.projectId, runId: 'r1', message: 'Make the title stand out more', format: 'carousel',
    selection: null, recentChat: [], lastCheckSummary: null, design, sink: { emit: (e) => env.events.push(e) }, budget: new RunBudget(1), ...over,
  });
}
const withEnv = async (responses: FakeResponse[], fn: (env: TestEnv) => Promise<void>, design = cleanDesign()) => {
  const env = await testEnv({ responses, design });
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
    expect(text).toMatch(/Current JSON of the parts named above \(edit from it; do not read them again\):\n<untrusted_source id="parts">\{"id":"n2"[^\n]*"font-size":"56px"/);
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

  test('the step limit still runs the review before the final reply', () => withEnv([
    size('n2', 56), ...Array.from({ length: 7 }, () => new FakeToolTurn([{ name: 'read_design', args: {} }])), pass, 'Calmer title; done.',
  ], async (env) => {
    const r = await run(env);
    expect(r).toMatchObject({ reply: 'Calmer title; done.', stopped: 'steps' });
    expect(reviews(env.events).map((e) => [e.round, e.passed])).toEqual([[1, true]]);
    expect(String(env.fake.calls[9]!.at(-1)!.content)).toMatch(/^Step limit reached/);
  }), 60000);

  test('cost cap during the review: draft committed, reply ends with "The design review was skipped: cost cap reached."', () => withEnv([size('n2', 56), 'Made the title calmer.', pass], async (env) => {
    // The cap sits between one and two cheap-tier fake calls: two agent calls run, the review is blocked.
    const r = await run(env, { budget: new RunBudget(1.5 * fakeCallUsd('cheap')) });
    expect(r.stopped).toBe('done');
    expect(r.reply).toBe('Made the title calmer.\n\nThe design review was skipped: cost cap reached.');
    expect(r.result?.applied).toHaveLength(1);
    expect(env.fake.calls).toHaveLength(2);
  }), 60000);

  test('cost cap during a polish round: draft committed, reply says the review was not finished and lists its open findings', () => withEnv([size('n2', 56), 'Made the title calmer.', fail, 'never reached'], async (env) => {
    // Two cheap agent calls fit under the cap and so does the review; the review (vision prices) pushes the total past it.
    const r = await run(env, { budget: new RunBudget(2 * fakeCallUsd('cheap') + 0.5 * fakeCallUsd('vision')) });
    expect(r.stopped).toBe('cost');
    expect(r.reply.split('\n')[0]).toBe('I stopped because this request reached its cost cap.');
    expect(r.reply).toContain('The design review was not finished: cost cap reached.');
    expect(r.reply).toMatch(/Still open:[\s\S]*The title crowds the page\./);
    expect(r.result?.applied).toHaveLength(1);
    expect(reviews(env.events)).toHaveLength(1);
  }), 60000);

  test('a P0 only the user can fix does not fail the review or start polish; the reply lists it under "Needs you"', () => withEnv([size('n2', 56), 'Made the title calmer.', needsYou(4)], async (env) => {
    const r = await run(env);
    expect(r.reply).toBe('Made the title calmer.\n\nNeeds you:\n- p1 n2: The photo is missing. Upload the photo.');
    expect(reviews(env.events).map((e) => e.passed)).toEqual([true]);
    expect(env.fake.calls).toHaveLength(3);
  }), 60000);

  test('a failed review whose open findings all need the user starts no polish round', () => withEnv([size('n2', 56), 'Made the title calmer.', needsYou(2)], async (env) => {
    const r = await run(env);
    expect(reviews(env.events).map((e) => e.passed)).toEqual([false]);
    expect(env.fake.calls).toHaveLength(3);
    expect(r.reply).toMatch(/^Made the title calmer\.\n\nNeeds you:\n- p1 n2: The photo is missing\./);
    expect(applied(env.events)!.polishFrom).toBeUndefined();
  }), 60000);

  test('a polish message lists only findings the agent can fix', () => withEnv([
    size('n2', 56), 'First.',
    { scores: scores(2), findings: [{ priority: 'P0', pageId: 'p1', partId: 'n4', problem: 'The photo is missing.', fix: 'Upload it.', needsUser: true }, { priority: 'P1', pageId: 'p1', partId: 'n2', problem: 'The title crowds the page.', fix: 'Use 56px.', needsUser: false }], summary: 'Crowded.' },
    'Left it.',
  ], async (env) => {
    await run(env);
    const text = ((env.fake.calls[3]!.at(-1) as HumanMessage).content as { type: string; text?: string }[]).filter((p) => p.type === 'text').map((p) => p.text).join('');
    expect(text).toContain('P1 p1 n2: The title crowds the page.');
    expect(text).not.toContain('The photo is missing');
  }), 60000);

  test('a polish change later undone does not reach the card: only the net change is saved', () => withEnv([
    size('n2', 56), 'First.', fail,
    edit([{ op: 'set', id: 'n2', path: 'style.text-align', valueJson: '"center"' }], 'Centre'), 'Second.', fail,
    edit([{ op: 'set', id: 'n2', path: 'style.text-align', valueJson: 'null' }], 'Uncentre'), 'Third.', fail,
    'Final.',
  ], async (env) => {
    await run(env);
    const ev = applied(env.events)!;
    expect(ev.result.applied).toEqual([{ op: 'set', id: 'n2', path: 'style.font-size', value: '56px' }]);
    expect(ev.polishFrom).toBeUndefined();
  }), 60000);

  test('a review that errors leaves the change in place and says the review did not run', () => withEnv([size('n2', 56), 'Made the title calmer.', { nonsense: true }, { still: 'bad' }], async (env) => {
    const r = await run(env);
    expect(r.reply).toBe('Made the title calmer.\n\nThe design review did not run.');
    expect(r.result?.applied).toHaveLength(1);
  }), 60000);
});

test('fixHints gives one how-to line per measured problem kind present, in a fixed order', () => {
  const c = (check: string): CheckItem => ({ check, severity: 'error', pageId: 'p1', nodeId: 'n2', message: 'm' }) as CheckItem;
  expect(fixHints([])).toEqual([]);
  const hints = fixHints([c('widow'), c('squashed'), c('squashed'), c('sanitise')]);
  expect(hints).toHaveLength(2);
  expect(hints[0]).toMatch(/^squashed: .*style\.flex-shrink.*"0"/);
  expect(hints[1]).toMatch(/^widow: .*style\.width/);
  for (const k of ['fill', 'largestGap', 'hollowPanel', 'groupOverlap', 'roleConsistency', 'overlap', 'contrast', 'restatesHeadline', 'repeatedLabel']) expect(fixHints([c(k)])).toEqual([expect.stringMatching(new RegExp(`^${k}: `))]);
});

test('space hints scale what is drawn: a stretched box no longer counts, so they never advise flex 1 (vb4 P1.1)', () => {
  const c = (check: string): CheckItem => ({ check, severity: 'error', pageId: 'p1', nodeId: 'n2', message: 'm' }) as CheckItem;
  for (const k of ['fill', 'largestGap', 'hollowPanel']) {
    const [hint] = fixHints([c(k)]);
    expect(hint).not.toMatch(/flex\W{0,3}1/);
    expect(hint).toMatch(/type step/);
  }
  expect(fixHints([c('hollowPanel')])[0]).toMatch(/shrink the panel/);
});

const textOf = (m: unknown) => {
  const c = (m as HumanMessage).content;
  return typeof c === 'string' ? c : (c as { type: string; text?: string }[]).filter((p) => p.type === 'text').map((p) => p.text).join('\n');
};

describe('a problem the request names (SYSTEM-CHANGES §9, §10)', () => {
  /** The headline sits in a box too short for its text: it was cut off before this message. */
  const cutOff = () => cleanDesign((d) => { Object.assign(nodeById(d, 'n2').style!, { height: '60px', overflow: 'hidden', 'flex-shrink': '0' }); });
  const problems = async (env: TestEnv) => namedProblems('fix the cut-off text', await measuredProblems(env.rt, env.projectId, cutOff()));
  const room = edit([{ op: 'set', id: 'n2', path: 'style.height', valueJson: 'null' }, { op: 'set', id: 'n2', path: 'style.overflow', valueJson: 'null' }], 'Give the headline room');

  test('an old error still on the page fails the review even with good scores, and polish names it', () => withEnv([
    size('n9', 34), 'Bigger label.', pass, room, 'Bigger label; the headline has room now.', pass,
  ], async (env) => {
    const r = await run(env, { message: 'Make the label bigger' });
    expect(reviews(env.events).map((e) => e.passed)).toEqual([false, true]);
    expect(textOf(env.fake.calls[3]!.at(-1))).toMatch(/Headline text is cut off by \d+px \(already there before this change\)/);
    expect(r.reply).toBe('Bigger label; the headline has room now.');
  }, cutOff()), 60000);

  test('E-cutoff: a fix that misses the named part goes back with that part first; the second one clears its id', () => withEnv([
    colour('n9', 'accent'), 'Fixed it.', pass, room, 'The headline has room now.', pass,
  ], async (env) => {
    const named = await problems(env);
    expect(named.map((c) => [c.check, c.nodeId])).toEqual([['overflow', 'n2']]);
    const r = await run(env, { message: 'fix the cut-off text', problems: named });
    // the request message carries the part by id, and the review knows which problem it is about
    expect(textOf(env.fake.calls[0]!.at(-1))).toMatch(/Problems the request is about[^\n]*\n<untrusted_source id="problems">p1: n2 · Headline · overflow error: Headline text is cut off by \d+px · \d+px/);
    expect(String(env.fake.calls[2]![0]!.content)).toContain('Problems the request is about: n2 (overflow).');
    // a recolour moves nothing, but the named problem is still there, so the review runs and fails
    expect(reviews(env.events).map((e) => e.passed)).toEqual([false, true]);
    expect(textOf(env.fake.calls[3]!.at(-1))).toContain('The problem the user asked you to fix is still there');
    expect(r.reply).toBe('The headline has room now.');
  }, cutOff()), 60000);

  test('a named problem the agent never clears is said by code, whatever the reply claims', () => withEnv([
    colour('n9', 'accent'), 'Fixed it.', pass, 'All fixed!',
  ], async (env) => {
    const r = await run(env, { message: 'fix the cut-off text', problems: await problems(env) });
    expect(r.reply).toMatch(/^All fixed!\n\nNot fixed yet:\n- p1: Headline text is cut off by \d+px$/);
  }, cutOff()), 60000);

  test('an old error on a field the user set by hand does not start polish; the reply lists it', () => withEnv([size('n9', 34), 'Bigger label.', pass], async (env) => {
    const r = await run(env, { message: 'Make the label bigger' });
    expect(reviews(env.events).map((e) => e.passed)).toEqual([true]);
    expect(r.reply).toBe('Bigger label.\n\nNeeds you:\n- p1 n5: Key is 40px past the left margin. You set this by hand, so I left it.');
  }, cleanDesign((d) => { Object.assign(nodeById(d, 'n5'), { move: { x: -40, y: 0 }, locked: ['move'] }); })), 60000);
});

test('a carousel review sends at most 3 pages, and the polish message keeps only as many images as the agent keeps', async () => {
  const four: Design = apply(apply(cleanDesign(), [{ op: 'duplicatePage', pageId: 'p11' }], { author: 'agent' }).design, [{ op: 'duplicatePage', pageId: 'p11' }], { author: 'agent' }).design;
  expect(four.pages).toHaveLength(4);
  const pad = edit(four.pages.map((p) => ({ op: 'set', id: p.root.id, path: 'style.padding-top', valueJson: '"72px"' })), 'More room');
  const env = await testEnv({ design: four, responses: [pad, 'Added room.', fail, 'Left it.'] });
  try {
    await run(env);
    const shots = (await env.rt.store.readProjectFile(env.projectId, 'runs/r1/shots.jsonl'))!.toString().trim().split('\n').map((l) => JSON.parse(l));
    expect(shots.map((x) => x.pageId)).toEqual(four.pages.slice(0, 3).map((p) => p.id));
    const polish = env.fake.calls[3]!.at(-1) as HumanMessage;
    const images = (polish.content as { type: string }[]).filter((p) => p.type === 'image_url');
    expect(images).toHaveLength(AGENT_KEEP_IMAGES);
    // The cover (first page) is among the images the agent sees, not trimmed away.
    const text = (polish.content as { type: string; text?: string }[]).filter((p) => p.type === 'text').map((p) => p.text).join('');
    expect(text).not.toMatch(/earlier screenshot of p1 removed/);
    expect(text).toContain(`Screenshots below: ${four.pages.slice(0, AGENT_KEEP_IMAGES).map((p) => p.id).join(', ')}.`);
  } finally { await env.cleanup(); }
}, 60000);
