import { expect, test, vi } from 'vitest';
import { COST_CAP_USD, TEAM_LIMITS, type RunEvent, type Storyline } from '@vb/schema';
import { fakeCallUsd } from '../../test/helpers.ts';
import { agentCalls, claimRoute, facts, LETTER, said, saveFacts, saveStory, saveTexts, TAP_INPUT, tapSlide, teamEnv, text, title, turn, words, write, type TeamEnv } from '../../test/team.ts';
import { forgetBudget } from '../graph/steps.ts';
import { activeRun, cancelRun, recoverRuns, readRunRecord, ResumeError, resumeRun, startRun, type ResumeValue } from '../graph/runs.ts';
import { FakeToolTurn } from '../models/fake.ts';
import { readRunMetrics } from '../metrics/metrics.ts';
import { readTrace } from '../trace/trace.ts';
import type { approveCopyPayload } from './graph.ts';
import { teamGraph } from './graph.ts';
import type { TeamState } from './state.ts';

vi.setConfig({ testTimeout: 20_000 });

type Card = ReturnType<typeof approveCopyPayload>;
const start = (t: TeamEnv, over: Partial<Parameters<typeof startRun>[1]> = {}) => startRun(t.rt, { projectId: t.projectId, input: TAP_INPUT, mode: 'interactive', sink: t.sink, ...over });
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
  const t = await teamEnv([saveFacts(), saveStory(), write()]);
  try {
    const { runId, status } = await start(t);
    expect(status).toBe('interrupted');
    expect(read(t, 0)).toContain('[p1] One tap feeds the kitchen, the bath and the garden.');
    expect(read(t, 1)).toContain('- f2: A closed day saved 40 litres');
    expect(read(t, 2)).toContain('Saved as version 1: 4 slides. Required words per slide, and what it holds: 1: 6 of 20, 2: ');
    expect(cards(t.events).map((c) => c.kind)).toEqual(['approve_copy']);
    expect(card(t)).toMatchObject({ storyline: { version: 1, slides: [{ job: 'cover' }, { title: { text: 'One tap feeds three places' } }, {}, { job: 'closing' }] }, copy: { version: 1, headline: { text: 'Do you know your main tap?' } }, open: [], changes: [], message: LETTER, sources: [{ id: 's1', kind: 'notes', label: 'Your notes' }] });
    expect(await readRunRecord(t.rt.store, t.projectId, runId)).toMatchObject({ status: 'interrupted' });
    expect(t.events.filter((e) => e.type === 'copy_saved' || e.type === 'agent_message')).toEqual([
      { type: 'copy_saved', version: 1, headline: 'Do you know your main tap?', texts: 6 },
      { type: 'agent_message', message: { id: 'm1', from: 'content', to: 'design', replyTo: null, text: LETTER } },
    ]);

    expect(await finish(t.rt, runId, approve(), t.sink)).toBe('done');
    const s = await stateOf(t, runId);
    const handover = await file(t, 'source/handover.md');
    expect(s.designTalk[0]).toEqual({ role: 'user', text: handover.trimEnd() });
    for (const part of [LETTER, 'We closed it for a day and saved 40 litres.', '### Slide 2 of 4 (p2, point): One closed tap saves water in three places.', '[h1] title: "One tap feeds three places" (f1)', 'Could be shown: One tap with a pipe to each place · labels l1, l2 · facts f1', '## Changed since the message was written\nNothing.']) expect(handover).toContain(part);
    expect(JSON.parse(await file(t, 'source/brief.json'))).toMatchObject({ coreMessage: 'One closed tap saves water in three places.', mustInclude: ['40 litres'] });
    expect(JSON.parse(await file(t, 'source/facts.json')).facts).toHaveLength(2);
    expect((JSON.parse(await file(t, 'source/storyline.json')) as Storyline).slides).toHaveLength(4);
    expect(await file(t, 'source/storyline.md')).toMatch(/^# Do you know your main tap\?\n[^]*## Sources\n\n- s1: notes/);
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
    saveFacts({ facts: [good!, { ...other!, quote: 'The water board praised our 40 litres' }] }), saveFacts({ facts: [other!] }), saveStory(), write(),
  ]);
  try {
    const { runId } = await start(t);
    expect(read(t, 1)).toContain('- "A closed day saved 40 litres": quote not found in the source. To fix it: copy one unbroken piece of one paragraph');
    expect(read(t, 2)).toContain('- f2: A closed day saved 40 litres');
    const s = await stateOf(t, runId);
    expect(s.facts.map((f) => f.id)).toEqual(['f1', 'f2']);
    expect(s.dropped).toEqual([]);
  } finally { await t.cleanup(); }
});

test('refused words come back with every reason at once: a statistic in an example, a relation without a fact, a claim', async () => {
  const bad = { slide: { texts: [...tapSlide().texts, text('t2', 'Water makes you happy'), text('e1', 'Saved 30% this week', { kind: 'example' })], showable: [{ ...tapSlide().showable[0]!, factIds: [] }] } };
  const t = await teamEnv([saveFacts(), saveStory(bad), saveStory(), write()], { route: claimRoute({ t2: 'a promised result' }) });
  try {
    const { runId } = await start(t);
    const refusal = read(t, 2);
    expect(refusal).toContain('Not saved.');
    expect(refusal).toContain('Slide 2: e1 "Saved 30% this week" is unsupported: 30% is a statistic, and example words may not state one.');
    expect(refusal).toContain('Slide 2, showable "One tap with a pipe to each place" has no fact behind it.');
    expect(refusal).toContain('Slide 2: t2 "Water makes you happy" is unsupported: a promised result.');
    expect((await stateOf(t, runId)).storyline).toMatchObject({ version: 1, slides: [{}, { texts: [{ id: 't1' }, { id: 'l1' }, { id: 'l2' }] }, {}, {}] });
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
  const again = await teamEnv([saveFacts({ facts: [...facts().facts, quote] }), saveTexts([...tapSlide().texts, text('t2', 'It saved 7 euros', { factIds: ['f3'] })]), write()], { workspace: t.root });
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
    saveFacts(), saveStory(), write(),
    saveStory({ slide: { title: title('h1', 'Close one tap'), texts: [text('t1', 'It saved 40 litres', { factIds: ['f2'] }), ...tapSlide().texts.slice(1)] } }), write(`${LETTER} The second line is shorter now.`),
  ]);
  try {
    const { runId } = await start(t);
    expect((await resumeRun(t.rt, runId, { kind: 'approve_copy', action: 'change', version: 1, edits: [{ id: 'h1', text: 'Close one tap' }], comment: 'Make the second line shorter' }, t.sink)).status).toBe('interrupted');
    const asked = read(t, 3);
    expect(asked).toContain('"Make the second line shorter"\nThe comment is saved as source s2');
    expect(asked).toContain('[h1] "One tap feeds three places" is now "Close one tap" (the user\'s own words: keep them)');
    expect(agentCalls(t)[3]!.filter((m) => m.getType() === 'ai')).toHaveLength(3);
    expect(card(t)).toMatchObject({ storyline: { version: 3, slides: [{}, { title: { text: 'Close one tap', byUser: true } }, {}, {}] }, changes: [{ id: 't1', after: 'It saved 40 litres' }] });

    await resumeRun(t.rt, runId, approve(3, [{ id: 'l2', text: 'Yard' }]), t.sink);
    const s = await stateOf(t, runId);
    expect(s.storyline!.version).toBe(4);
    // The design stage gets the words of its slide, with the user's change.
    expect(s.copy).toMatchObject({ version: 4, headline: { id: 'h1' }, texts: [{ id: 't1' }, { id: 'l1' }, { id: 'l2', text: 'Yard' }] });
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
  const t = await teamEnv([saveFacts(), saveStory(), write()]);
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
  const t = await teamEnv([write(), saveFacts(), saveStory(), write('Here are the words.'), write('Here are the words.')]);
  try {
    await start(t);
    expect(read(t, 1)).toContain('there is no saved storyline yet');
    expect(read(t, 4)).toContain('this says too little for a colleague who was not there');
    expect(card(t).message).toBe('Here are the words.');
  } finally { await t.cleanup(); }
});

test('mistakes with tools are answered, not fatal: no tool, an unknown one, wrong arguments, two at once', async () => {
  const two = new FakeToolTurn([{ name: 'save_storyline', args: words() }, { name: 'message_designer', args: { message: LETTER } }]);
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
  const claims = { slide: { texts: [...tapSlide().texts, text('t2', 'Water makes you happy')] } };
  const worse = { ...claims, mustInclude: ['40 litres', 'Brunnthal'] };
  const t = await teamEnv([saveFacts(), ...Array.from({ length: TEAM_LIMITS.contentFirstSteps - 1 }, (_, i) => saveStory(i === 3 ? claims : worse))], { route: claimRoute({ t2: 'a promised result' }) });
  try {
    const { runId } = await start(t);
    expect(agentCalls(t)).toHaveLength(TEAM_LIMITS.contentFirstSteps);
    expect(read(t, TEAM_LIMITS.contentFirstSteps - 1)).toContain('1 step left. Save the storyline if it is not saved, then write to the designer.');
    expect(card(t)).toMatchObject({ storyline: { version: 1, slides: [{}, { texts: { length: 4 } }, {}, {}] }, open: ['Slide 2: t2 "Water makes you happy" is unsupported: a promised result.'] });
    expect(card(t).message).toContain('ran out of steps before it could write');
    // The user decides: approved as it is.
    expect(await finish(t.rt, runId, approve(), t.sink)).toBe('done');
  } finally { await t.cleanup(); }
  const none = await teamEnv(Array.from({ length: TEAM_LIMITS.contentFirstSteps }, () => 'Thinking about it.'));
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    expect((await start(none)).status).toBe('failed');
    expect(none.events.find((e) => e.type === 'error')).toMatchObject({ error: { message: 'The content agent did not finish the storyline in 10 steps' } });
  } finally { error.mockRestore(); await none.cleanup(); }
});

test('the cost cap stops the agent; saved words still reach the card', async () => {
  const t = await teamEnv([saveFacts(), saveStory(), write()]);
  try {
    let n = 0;
    const step = t.rt.models.step.bind(t.rt.models);
    t.rt.models.step = async (ctx, args) => { if (++n === 3) ctx.budget!.add({ node: 'x', model: 'x', inputTokens: 0, outputTokens: 0, usd: COST_CAP_USD, ms: 0 }); return step(ctx, args); };
    expect((await start(t)).status).toBe('interrupted');
    expect(card(t)).toMatchObject({ copy: { version: 1 } });
    expect(card(t).message).toContain('ran out of steps');
  } finally { await t.cleanup(); }
});

test('questions: at most two; batch mode answers the first from the scenario and skips the next', async () => {
  const ask = (q: string) => turn('ask_user', { question: q, reason: 'r' });
  const t = await teamEnv([ask('One?'), ask('Two?'), ask('Three?'), saveFacts(), saveStory(), write()]);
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
  const t = await teamEnv([turn('read_source', { target: 'https://evil.example/?q=secret' }), turn('read_source', { target: 's1' }), turn('read_source', { target: 'http://127.0.0.1/x' }), saveFacts(), saveStory(), write()]);
  try {
    await start(t, { input: { ...TAP_INPUT, text: `${TAP_INPUT.text}\n\nSee http://127.0.0.1/x.` } });
    expect(read(t, 1)).toContain('Not read: neither the user nor the research gave this link.');
    expect(read(t, 2)).toContain('[p1] One tap feeds the kitchen');
    // Given by the user, but the safe fetcher still refuses an address inside the network.
    expect(read(t, 3)).toContain('The page could not be read (blocked_host)');
  } finally { await t.cleanup(); }
});

test('the saved state is plain data without image bytes, and a run waiting on the words survives a restart', async () => {
  const t = await teamEnv([saveFacts(), saveStory(), write()]);
  try {
    const { runId } = await start(t);
    const s = await stateOf(t, runId);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
    expect(JSON.stringify(s)).not.toMatch(/data:image|"type":"Buffer"/);
    // The server stopped before it could write down that the run waits.
    const record = (await readRunRecord(t.rt.store, t.projectId, runId))!;
    await t.rt.store.writeProjectFile(t.projectId, `runs/${runId}/run.json`, JSON.stringify({ ...record, status: 'running', interrupt: undefined }));
    expect(await recoverRuns(t.rt)).toEqual({ interrupted: 1, stopped: 0 });
    expect(await readRunRecord(t.rt.store, t.projectId, runId)).toMatchObject({ status: 'interrupted', interrupt: { kind: 'approve_copy' } });
    expect(await finish(t.rt, runId, approve(), t.sink)).toBe('done');
  } finally { await t.cleanup(); }
});

test('words the check gave no answer for are saved and named on the card', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const t = await teamEnv([saveFacts(), saveStory(), write()], { route: (m) => (said(m).includes('You check the words of one carousel') ? new Error('model exploded') : undefined) });
  try {
    await start(t);
    expect(card(t).open[0]).toMatch(/^Not checked against the facts, because the check gave no answer: .*l1/);
  } finally { error.mockRestore(); await t.cleanup(); }
});

test('without the design stage the run ends with the approved storyline and its files; nothing is drawn', async () => {
  const t = await teamEnv([saveFacts(), saveStory(), write()], { designStage: false });
  try {
    const { runId } = await start(t);
    const before = (await t.rt.store.listVersions(t.projectId)).length;
    expect((await resumeRun(t.rt, runId, approve(1, [{ id: 'h1', text: 'Close one tap' }]), t.sink)).status).toBe('done');
    expect((JSON.parse(await file(t, 'source/storyline.json')) as Storyline).slides[1]!.title).toMatchObject({ text: 'Close one tap', byUser: true });
    expect(await file(t, 'source/handover.md')).toContain(LETTER);
    expect((await t.rt.store.listVersions(t.projectId)).length).toBe(before);
    expect((await readTrace(t.rt.store, t.projectId, runId)).map((x) => x.node)).not.toContain('design_agent');
    expect(await readRunMetrics(t.rt.store, t.projectId, runId)).toMatchObject({ status: 'done', branches: [] });
  } finally { await t.cleanup(); }
});

test('the user\'s number of slides is in the first message and is held to', async () => {
  const t = await teamEnv([saveFacts(), saveStory(), saveStory(), write()]);
  try {
    await start(t, { input: { ...TAP_INPUT, slides: 5 } });
    expect(read(t, 0)).toContain('The user wants 5 slides.');
    expect(read(t, 2)).toContain('The user asked for 5 slides; there are 4.');
  } finally { await t.cleanup(); }
});

test('a link that cannot be read ends the run before any paid call, and asks for the text', async () => {
  const t = await teamEnv([]);
  try {
    const out = await start(t, { input: { kind: 'link', url: 'http://127.0.0.1:9/x' } });
    expect(out.status).toBe('needs_text');
    expect(t.fake.calls).toHaveLength(0);
    expect(t.events.at(-1)).toEqual({ type: 'run_status', runId: out.runId, status: 'needs_text' });
  } finally { await t.cleanup(); }
});

test('a run whose checkpoint is gone is marked failed at server start', async () => {
  const t = await teamEnv([saveFacts(), saveStory(), write()]);
  try {
    const { runId } = await start(t);
    const rec = (await readRunRecord(t.rt.store, t.projectId, runId))!;
    const other = await t.rt.store.createProject({ name: 'Other', design: await t.rt.store.loadDesign(t.projectId) });
    await t.rt.store.writeProjectFile(other.id, 'runs/latest-generation.json', JSON.stringify({ runId: 'r-gone' }));
    await t.rt.store.writeProjectFile(other.id, 'runs/r-gone/run.json', JSON.stringify({ ...rec, runId: 'r-gone', projectId: other.id, status: 'running' }));
    await recoverRuns(t.rt);
    expect(['failed', 'stopped']).toContain((await readRunRecord(t.rt.store, other.id, 'r-gone'))!.status);
  } finally { await t.cleanup(); }
});

test('cancelling a run while it works stops it: no card, nothing saved, and it is not active any more', async () => {
  const t = await teamEnv([saveFacts(), saveStory(), write()]);
  try {
    const before = (await t.rt.store.listVersions(t.projectId)).length;
    let runId = '';
    const sink = { emit: (e: RunEvent) => {
      t.events.push(e);
      if (e.type === 'run_status' && e.status === 'running') runId = e.runId;
      if (e.type === 'agent_step' && e.tool === 'save_facts') void cancelRun(t.rt, runId);
    } };
    expect((await start(t, { sink })).status).toBe('cancelled');
    expect(cards(t.events)).toEqual([]);
    expect(await activeRun(t.rt.store, t.projectId)).toBeNull();
    expect((await t.rt.store.listVersions(t.projectId)).length).toBe(before);
  } finally { await t.cleanup(); }
});

test('a failed step is in the metrics too: what it paid is not lost', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const t = await teamEnv([saveFacts(), Object.assign(new Error('bad request'), { status: 400 })]);
  try {
    const { runId, status } = await start(t);
    expect(status).toBe('failed');
    const paid = (await readTrace(t.rt.store, t.projectId, runId)).reduce((a, x) => a + x.usd, 0);
    expect(paid).toBeGreaterThan(0);
    expect((await readRunMetrics(t.rt.store, t.projectId, runId))!.costUsd).toBeCloseTo(paid, 9);
  } finally { error.mockRestore(); await t.cleanup(); }
});

test('a storyline saved with the last step still gets its letter: one step more, with only that tool', async () => {
  const late = [...Array.from({ length: TEAM_LIMITS.contentFirstSteps - 2 }, () => 'Thinking about it.'), saveFacts(), saveStory()];
  const t = await teamEnv([...late, write()]);
  try {
    expect((await start(t)).status).toBe('interrupted');
    expect(agentCalls(t)).toHaveLength(TEAM_LIMITS.contentFirstSteps + 1);
    expect(read(t, TEAM_LIMITS.contentFirstSteps)).toContain('Write to the designer with message_designer now.');
    expect(card(t).message).toBe(LETTER);
  } finally { await t.cleanup(); }
  // Only one more: an agent that uses it for something else gets code's letter.
  const wrong = await teamEnv([...late, saveStory()]);
  try {
    expect((await start(wrong)).status).toBe('interrupted');
    expect(agentCalls(wrong)).toHaveLength(TEAM_LIMITS.contentFirstSteps + 1);
    expect(card(wrong).message).toContain('ran out of steps before it could write');
  } finally { await wrong.cleanup(); }
});

test('a quote with a small slip is saved in the source\'s own words; one that proves nothing is refused with what to do', async () => {
  const fact = (claim: string, quote: string) => ({ claim, quote, sourceId: 's1', paragraphId: 'p1' });
  const t = await teamEnv([saveFacts({ facts: [
    fact('One tap feeds the garden', 'One tap feeds the kitchen, the bath... and the garden.'), fact('A closed day saved 40 litres', 'We closed it for one day and saved 40 litres.'), fact('It saved 90 litres', 'We closed it for a day and saved 40 litres.'),
  ] }), saveFacts(), saveStory(), write()]);
  try {
    await start(t);
    expect(read(t, 1)).toContain('Saved:\n- f1: One tap feeds the garden\n- f2: A closed day saved 40 litres');
    expect(read(t, 1)).toContain('the quote must hold every number of the claim. When they stand in different places, save two facts');
    const { facts: saved } = JSON.parse(await file(t, 'source/facts.json')) as { facts: { quote: string; paragraphId: string }[] };
    expect(saved[1]).toMatchObject({ quote: 'We closed it for a day and saved 40 litres.', paragraphId: 'p2' });
  } finally { await t.cleanup(); }
});

test('the first save gives the titles back once as one list; a second save goes straight to the letter', async () => {
  const t = await teamEnv([saveFacts(), saveStory(), saveStory({ slide: { title: title('h1', 'Your garden hangs on one tap', { factIds: ['f1'] }) } }), write()]);
  try {
    await start(t);
    expect(read(t, 2)).toContain('1. Do you know your main tap?\n2. One tap feeds three places\n3. We shut the valve for a day\n4. Find yours before the next holiday\nThe cover promises: What the main tap decides');
    expect(read(t, 3)).toContain('Write to the designer with message_designer now.');
    expect(read(t, 3)).not.toContain('Now read only the titles');
    expect(card(t)).toMatchObject({ storyline: { version: 2 } });
  } finally { await t.cleanup(); }
});
