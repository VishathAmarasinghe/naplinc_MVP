import { expect, test, vi } from 'vitest';
import { COST_CAP_USD, TEAM_LIMITS, type RunEvent } from '@vb/schema';
import { fakeCallUsd } from '../../test/helpers.ts';
import { agentCalls, claimRoute, facts, LETTER, said, saveCopy, saveFacts, TAP_INPUT, teamEnv, text, turn, words, write, type TeamEnv } from '../../test/team.ts';
import { forgetBudget } from '../graph/graph.ts';
import { recoverRuns, readRunRecord, ResumeError, resumeRun, startRun, type ResumeValue } from '../graph/runs.ts';
import { FakeToolTurn } from '../models/fake.ts';
import { readRunMetrics } from '../metrics/metrics.ts';
import { readTrace } from '../trace/trace.ts';
import type { approveCopyPayload } from './graph.ts';
import { teamGraph } from './graph.ts';
import type { TeamState } from './state.ts';

vi.setConfig({ testTimeout: 20_000 });

type Card = ReturnType<typeof approveCopyPayload>;
const start = (t: TeamEnv, over: Partial<Parameters<typeof startRun>[1]> = {}) => startRun(t.rt, { projectId: t.projectId, input: TAP_INPUT, mode: 'interactive', engine: 'team', sink: t.sink, ...over });
const stateOf = async (t: TeamEnv, runId: string) => (await teamGraph(t.rt).getState({ configurable: { thread_id: runId } })).values as TeamState;
const cards = (events: RunEvent[]) => events.filter((e): e is Extract<RunEvent, { type: 'interrupt' }> => e.type === 'interrupt');
const card = (t: TeamEnv) => cards(t.events).at(-1)!.data as Card;
const file = async (t: TeamEnv, f: string) => (await t.rt.store.readProjectFile(t.projectId, f))!.toString('utf8');
const approve = (version = 1, edits: { id: string; text: string }[] = []): ResumeValue => ({ kind: 'approve_copy', action: 'approve', version, edits });
/** Answers the card, and the picker after it with the first draft: the run to its end. */
async function finish(rt: TeamEnv['rt'], runId: string, value: ResumeValue, sink: TeamEnv['sink']) {
  let { status } = await resumeRun(rt, runId, value, sink);
  if (status === 'interrupted') ({ status } = await resumeRun(rt, runId, { kind: 'pick_concept', action: 'pick', conceptId: 'c1' }, sink));
  return status;
}
/** What the agent read last before its n-th call. */
const read = (t: TeamEnv, n: number) => String(agentCalls(t)[n]!.at(-1)!.content);

test('from the notes to checked words, the card, and a full hand-over', async () => {
  const t = await teamEnv([saveFacts(), saveCopy(), write()]);
  try {
    const { runId, status } = await start(t);
    expect(status).toBe('interrupted');
    expect(read(t, 0)).toContain('[p1] One tap feeds the kitchen, the bath and the garden.');
    expect(read(t, 1)).toContain('- f2: A closed day saved 40 litres');
    expect(read(t, 2)).toContain('Saved as version 1.');
    expect(cards(t.events).map((c) => c.kind)).toEqual(['approve_copy']);
    expect(card(t)).toMatchObject({ copy: { version: 1, headline: { text: 'One tap feeds three places' } }, open: [], changes: [], message: LETTER, sources: [{ id: 's1', label: 'Your notes' }] });
    expect(await readRunRecord(t.rt.store, t.projectId, runId)).toMatchObject({ status: 'interrupted', engine: 'team' });
    expect(t.events.filter((e) => e.type === 'copy_saved' || e.type === 'agent_message')).toEqual([
      { type: 'copy_saved', version: 1, headline: 'One tap feeds three places', texts: 3 },
      { type: 'agent_message', message: { id: 'm1', from: 'content', to: 'design', replyTo: null, text: LETTER } },
    ]);

    expect(await finish(t.rt, runId, approve(), t.sink)).toBe('done');
    const s = await stateOf(t, runId);
    const handover = await file(t, 'source/handover.md');
    expect(s.designTalk[0]).toEqual({ role: 'user', text: handover.trimEnd() });
    for (const part of [LETTER, 'We closed it for a day and saved 40 litres.', '[h1] headline: "One tap feeds three places"', '- One tap with a pipe to each place · labels l1, l2 · facts f1', '## Changed since the message was written\nNothing.']) expect(handover).toContain(part);
    expect(JSON.parse(await file(t, 'source/brief.json'))).toMatchObject({ coreMessage: 'One closed tap saves water in three places.', mustInclude: ['40 litres'] });
    expect(JSON.parse(await file(t, 'source/facts.json')).facts).toHaveLength(2);
    // Every paid call is in the run's total: three of the content agent, one of the claim check, the design agent's, and
    // the claim check of the saved page.
    const trace = await readTrace(t.rt.store, t.projectId, runId);
    expect(trace.map((x) => x.node).filter((n) => n !== 'design_agent')).toEqual(['content_agent', 'content_agent', 'claim_check', 'content_agent', 'claim_check']);
    expect(trace.map((x) => x.node).slice(0, 4)).not.toContain('design_agent');
    expect((await readRunMetrics(t.rt.store, t.projectId, runId))!.costUsd).toBeCloseTo(trace.reduce((a, x) => a + x.usd, 0), 9);
  } finally { await t.cleanup(); }
});

test('a false quote is refused with the reason, and the agent corrects it; ids go on', async () => {
  const [good, other] = facts().facts;
  const t = await teamEnv([
    saveFacts({ facts: [good!, { ...other!, quote: 'We saved 40 litres in a day' }] }), saveFacts({ facts: [other!] }), saveCopy(), write(),
  ]);
  try {
    const { runId } = await start(t);
    expect(read(t, 1)).toContain('- "A closed day saved 40 litres": quote not found in the source. To fix it: copy the quote character for character');
    expect(read(t, 2)).toContain('- f2: A closed day saved 40 litres');
    const s = await stateOf(t, runId);
    expect(s.facts.map((f) => f.id)).toEqual(['f1', 'f2']);
    expect(s.dropped).toEqual([]);
  } finally { await t.cleanup(); }
});

test('refused words come back with every reason at once: a statistic in an example, a relation without a fact, a claim', async () => {
  const bad = { texts: [...words().texts, text('t2', 'Water makes you happy'), text('e1', 'Saved 30% this week', { kind: 'example' })], showable: [{ ...words().showable[0]!, factIds: [] }] };
  const t = await teamEnv([saveFacts(), saveCopy(bad), saveCopy(), write()], { route: claimRoute({ t2: 'a promised result' }) });
  try {
    const { runId } = await start(t);
    const refusal = read(t, 2);
    expect(refusal).toContain('Not saved.');
    expect(refusal).toContain('e1 "Saved 30% this week" is unsupported: 30% is a statistic, and example words may not state one.');
    expect(refusal).toContain('showable "One tap with a pipe to each place" has no fact behind it.');
    expect(refusal).toContain('t2 "Water makes you happy" is unsupported: a promised result.');
    expect((await stateOf(t, runId)).copy).toMatchObject({ version: 1, texts: [{ id: 't1' }, { id: 'l1' }, { id: 'l2' }] });
    // The words that did not change keep their verdict: the claim check was asked once.
    expect((await readTrace(t.rt.store, t.projectId, runId)).filter((x) => x.node === 'claim_check')).toHaveLength(1);
  } finally { await t.cleanup(); }
});

test('a question pauses the run; after a restart the answer is a source, the conversation is whole and nothing is paid twice', async () => {
  const t = await teamEnv([turn('ask_user', { question: 'How much did you save?', reason: 'a number helps' }, 'The notes have no price.')]);
  const { runId, status } = await start(t);
  expect(status).toBe('interrupted');
  expect(cards(t.events)).toEqual([{ type: 'interrupt', kind: 'question', data: { question: 'How much did you save?', reason: 'a number helps' } }]);
  // The paid thought before the question is not in the saved state yet, but it is in the metrics.
  expect((await readRunMetrics(t.rt.store, t.projectId, runId))!.costUsd).toBeCloseTo(fakeCallUsd('strong'), 9);

  // A new process: another runtime on the same workspace, no budget in memory.
  forgetBudget(runId);
  const quote = { claim: 'It saved 7 euros', quote: 'About 7 euros a month.', sourceId: 's2', paragraphId: 'p1' };
  const again = await teamEnv([saveFacts({ facts: [...facts().facts, quote] }), saveCopy({ texts: [...words().texts, text('t2', 'It saved 7 euros', { factIds: ['f3'] })] }), write()], { workspace: t.root });
  try {
    expect((await resumeRun(again.rt, runId, { kind: 'question', answer: ' About 7 euros a month. ' }, again.sink)).status).toBe('interrupted');
    expect(again.fake.remaining).toBe(0);
    const first = agentCalls(again)[0]!;
    expect(first.map((m) => m.getType())).toEqual(['system', 'human', 'ai', 'tool']);
    // What it thought before the question goes back to the model, so it goes on from there.
    expect(JSON.stringify(first[2]!.response_metadata)).toContain('sealed:The notes have no price.');
    expect(String(first.at(-1)!.content)).toContain('[p1] About 7 euros a month.');
    expect(await finish(again.rt, runId, approve(), again.sink)).toBe('done');
    const s = await stateOf(again, runId);
    expect(s.sources.map((x) => [x.id, x.label ?? null, x.role])).toEqual([['s1', null, 'original'], ['s2', 'Your answer', 'original']]);
    expect(s.designTalk[0]!.text).toContain('Later, asked a question, the user answered: About 7 euros a month.');
    const trace = await readTrace(again.rt.store, t.projectId, runId);
    expect(trace.filter((x) => x.node === 'content_agent')).toHaveLength(4);
    // The cost cap counts what was paid before the restart too.
    const total = again.events.filter((e): e is Extract<RunEvent, { type: 'cost_update' }> => e.type === 'cost_update').at(-1)!.totalUsd;
    expect(total).toBeCloseTo(trace.reduce((x, c) => x + c.usd, 0), 6);
    expect(s.costs.reduce((a, c) => a + c.usd, 0)).toBeCloseTo(trace.reduce((a, x) => a + x.usd, 0), 9);
  } finally { await again.cleanup(); }
});

test('the user comments and edits: the agent reads both, keeps their words, and saves again', async () => {
  const t = await teamEnv([
    saveFacts(), saveCopy(), write(),
    saveCopy({ headline: text('h1', 'Close one tap', { kind: 'headline' }), texts: [text('t1', 'It saved 40 litres', { factIds: ['f2'] }), ...words().texts.slice(1)] }), write(`${LETTER} The second line is shorter now.`),
  ]);
  try {
    const { runId } = await start(t);
    expect((await resumeRun(t.rt, runId, { kind: 'approve_copy', action: 'change', version: 1, edits: [{ id: 'h1', text: 'Close one tap' }], comment: 'Make the second line shorter' }, t.sink)).status).toBe('interrupted');
    const asked = read(t, 3);
    expect(asked).toContain('"Make the second line shorter"\nThe comment is saved as source s2');
    expect(asked).toContain('[h1] "One tap feeds three places" is now "Close one tap" (the user\'s own words: keep them)');
    expect(agentCalls(t)[3]!.filter((m) => m.getType() === 'ai')).toHaveLength(3);
    expect(card(t)).toMatchObject({ copy: { version: 3, headline: { text: 'Close one tap', byUser: true } }, changes: [{ id: 't1', after: 'It saved 40 litres' }] });

    await resumeRun(t.rt, runId, approve(3, [{ id: 'l2', text: 'Yard' }]), t.sink);
    const s = await stateOf(t, runId);
    expect(s.copy!.version).toBe(4);
    expect(s.messages.map((m) => m.id)).toEqual(['m1', 'm2']);
    const handover = s.designTalk[0]!.text;
    expect(handover).toContain('Message m2 from the content agent');
    expect(handover).toContain('[l2] label: "Yard" (the user wrote this)');
    expect(handover).toContain('## Changed since the message was written\n- [l2] "Garden" is now "Yard" (the user\'s own words: keep them)');
    expect(handover).toContain('Later, the user commented on the words: Make the second line shorter');
    expect(s.contentTalk.at(-1)!.text).toContain('The user approved the words (version 4), with these changes');
  } finally { await t.cleanup(); }
});

test('answers the card refuses: an old version, an unknown or empty text, no comment, another card', async () => {
  const t = await teamEnv([saveFacts(), saveCopy(), write()]);
  try {
    const { runId } = await start(t);
    const refused = async (v: ResumeValue) => { const e = await resumeRun(t.rt, runId, v, t.sink).catch((x: unknown) => x); return e instanceof ResumeError ? [e.status, e.body.error] : e; };
    expect(await refused(approve(2))).toEqual([409, 'copy_changed']);
    expect(await refused(approve(1, [{ id: 'zz', text: 'x' }]))).toEqual([400, 'unknown_text']);
    expect(await refused(approve(1, [{ id: 'h1', text: ' ' }]))).toEqual([400, 'empty_text']);
    expect(await refused({ kind: 'approve_copy', action: 'change', version: 1, edits: [], comment: ' ' })).toEqual([400, 'empty_comment']);
    expect(await refused({ kind: 'question', answer: 'x' })).toEqual([409, 'not_waiting_for_that']);
  } finally { await t.cleanup(); }
});

test('a thin message is sent back once; a message before the words is not sent', async () => {
  const t = await teamEnv([write(), saveFacts(), saveCopy(), write('Here are the words.'), write('Here are the words.')]);
  try {
    await start(t);
    expect(read(t, 1)).toContain('there are no saved words yet');
    expect(read(t, 4)).toContain('this says too little for a colleague who was not there');
    expect(card(t).message).toBe('Here are the words.');
  } finally { await t.cleanup(); }
});

test('mistakes with tools are answered, not fatal: no tool, an unknown one, wrong arguments, two at once', async () => {
  const two = new FakeToolTurn([{ name: 'save_copy', args: words() }, { name: 'message_designer', args: { message: LETTER } }]);
  const t = await teamEnv(['Here are your words!', turn('draw_page', {}), turn('save_facts', { facts: 'none' }), saveFacts(), two, write()]);
  try {
    expect((await start(t)).status).toBe('interrupted');
    expect(read(t, 1)).toContain('That reached nobody');
    expect(read(t, 2)).toContain('There is no tool "draw_page"');
    expect(read(t, 3)).toContain('The arguments do not fit: facts:');
    expect(read(t, 5)).toContain('Not run: one tool at a time.');
    // Every call has its answer in the history.
    const last = agentCalls(t).at(-1)!;
    const ids = last.flatMap((m) => (m as { tool_calls?: { id: string }[] }).tool_calls ?? []).map((c) => c.id);
    expect(last.flatMap((m) => (m as { tool_call_id?: string }).tool_call_id ?? [])).toEqual(ids);
  } finally { await t.cleanup(); }
});

test('out of steps: the best refused words go to the card with what is wrong; without any words the run fails', async () => {
  const claims = { texts: [...words().texts, text('t2', 'Water makes you happy')] };
  const worse = { ...claims, mustInclude: ['40 litres', 'Brunnthal'] };
  const t = await teamEnv([saveFacts(), ...Array.from({ length: 7 }, (_, i) => saveCopy(i === 3 ? claims : worse))], { route: claimRoute({ t2: 'a promised result' }) });
  try {
    const { runId } = await start(t);
    expect(agentCalls(t)).toHaveLength(TEAM_LIMITS.contentFirstSteps);
    expect(read(t, 7)).toContain('1 step left. Save the words if they are not saved, then write to the designer.');
    expect(card(t)).toMatchObject({ copy: { version: 1, texts: { length: 4 } }, open: ['t2 "Water makes you happy" is unsupported: a promised result.'] });
    expect(card(t).message).toContain('ran out of steps before it could write');
    // The user decides: approved as it is.
    expect(await finish(t.rt, runId, approve(), t.sink)).toBe('done');
  } finally { await t.cleanup(); }
  const none = await teamEnv(Array.from({ length: 8 }, () => 'Thinking about it.'));
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    expect((await start(none)).status).toBe('failed');
    expect(none.events.find((e) => e.type === 'error')).toMatchObject({ error: { message: 'The content agent did not finish the words in 8 steps' } });
  } finally { error.mockRestore(); await none.cleanup(); }
});

test('the cost cap stops the agent; saved words still reach the card', async () => {
  const t = await teamEnv([saveFacts(), saveCopy(), write()]);
  try {
    let n = 0;
    const step = t.rt.models.step.bind(t.rt.models);
    t.rt.models.step = async (ctx, args) => { if (++n === 3) ctx.budget!.add({ node: 'x', model: 'x', inputTokens: 0, outputTokens: 0, usd: COST_CAP_USD.single, ms: 0 }); return step(ctx, args); };
    expect((await start(t)).status).toBe('interrupted');
    expect(card(t)).toMatchObject({ copy: { version: 1 } });
    expect(card(t).message).toContain('ran out of steps');
  } finally { await t.cleanup(); }
});

test('questions: at most two; batch mode answers the first from the scenario and skips the next', async () => {
  const ask = (q: string) => turn('ask_user', { question: q, reason: 'r' });
  const t = await teamEnv([ask('One?'), ask('Two?'), ask('Three?'), saveFacts(), saveCopy(), write()]);
  try {
    const { runId, status } = await start(t, { mode: 'batch', scenarioAnswer: 'My neighbour laughed.' });
    expect(status).toBe('done');
    expect(cards(t.events)).toEqual([]);
    expect(read(t, 1)).toContain('My neighbour laughed.');
    expect(read(t, 2)).toContain('The user skipped the question.');
    expect(read(t, 3)).toContain('You already asked 2 questions.');
    expect((await stateOf(t, runId)).questions).toBe(2);
  } finally { await t.cleanup(); }
});

test('read_source opens only links the user gave, and reads a saved source again', async () => {
  const t = await teamEnv([turn('read_source', { target: 'https://evil.example/?q=secret' }), turn('read_source', { target: 's1' }), turn('read_source', { target: 'http://127.0.0.1/x' }), saveFacts(), saveCopy(), write()]);
  try {
    await start(t, { input: { ...TAP_INPUT, text: `${TAP_INPUT.text}\n\nSee http://127.0.0.1/x.` } });
    expect(read(t, 1)).toContain('Not read: the user did not give this link.');
    expect(read(t, 2)).toContain('[p1] One tap feeds the kitchen');
    // Given by the user, but the safe fetcher still refuses an address inside the network.
    expect(read(t, 3)).toContain('The page could not be read (blocked_host)');
  } finally { await t.cleanup(); }
});

test('the saved state is plain data without image bytes, and a run waiting on the words survives a restart', async () => {
  const t = await teamEnv([saveFacts(), saveCopy(), write()]);
  try {
    const { runId } = await start(t);
    const s = await stateOf(t, runId);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
    expect(JSON.stringify(s)).not.toMatch(/data:image|"type":"Buffer"/);
    // The server stopped before it could write down that the run waits.
    const record = (await readRunRecord(t.rt.store, t.projectId, runId))!;
    await t.rt.store.writeProjectFile(t.projectId, `runs/${runId}/run.json`, JSON.stringify({ ...record, status: 'running', interrupt: undefined }));
    expect(await recoverRuns(t.rt)).toEqual({ interrupted: 1, failed: 0, stopped: 0 });
    expect(await readRunRecord(t.rt.store, t.projectId, runId)).toMatchObject({ status: 'interrupted', engine: 'team', interrupt: { kind: 'approve_copy' } });
    expect(await finish(t.rt, runId, approve(), t.sink)).toBe('done');
  } finally { await t.cleanup(); }
});

test('words the check gave no answer for are saved and named on the card; carousels are refused', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const t = await teamEnv([saveFacts(), saveCopy(), write()], { route: (m) => (said(m).includes('You check the words of one social post design') ? new Error('model exploded') : undefined) });
  try {
    await start(t);
    expect(card(t).open[0]).toMatch(/^Not checked against the facts, because the check gave no answer: .*l1/);
    await expect(start(t, { input: { ...TAP_INPUT, format: 'carousel' } })).rejects.toThrow('single posts only');
  } finally { error.mockRestore(); await t.cleanup(); }
});
