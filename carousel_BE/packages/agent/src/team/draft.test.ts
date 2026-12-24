import { expect, test, vi } from 'vitest';
import { COST_CAP_USD, TEAM_LIMITS, walkNodes, type Design, type Node, type RunEvent, type Storyline } from '@vb/schema';
import { fakeMeasurer } from '../../test/fakeMeasurer.ts';
import {
  agentCalls, callsIn, cover, directions, draw, edit, FOOTER, LETTER, pageOf, plainPage, plan, REVIEW, see, stageOf, style, title, said, saveStory, saveTexts, saveFacts, scriptRoute, submit, TAP_INPUT, tapPage, tapSlide, teamEnv, text, turn, words, write, type TeamEnv,
} from '../../test/team.ts';
import { forgetBudget } from '../graph/steps.ts';
import type { FakeRoute } from '../models/fake.ts';
import { activeRun, cancelRun, continueRun, readRunRecord, recoverRuns, ResumeError, resumeRun, startRun, type ResumeValue } from '../graph/runs.ts';
import { readRunMetrics } from '../metrics/metrics.ts';
import { CONCEPT_FILE } from '../review/problems.ts';
import { readTrace } from '../trace/trace.ts';
import { claimsOf } from './design/gate.ts';
import { teamGraph } from './graph.ts';
import { pageWords } from './storyline.ts';
import type { TeamState } from './state.ts';

vi.setConfig({ testTimeout: 30_000 });

/** From the approved words to the saved carousel: three looks at once, the conversation and the pick. What follows the pick is in slides.test.ts. */

const WORDS = [saveFacts(), saveStory(), write(LETTER)];
const start = (t: TeamEnv, mode: 'batch' | 'interactive' = 'batch') => startRun(t.rt, { projectId: t.projectId, input: TAP_INPUT, mode, sink: t.sink });
const stateOf = async (t: TeamEnv, runId: string) => (await teamGraph(t.rt).getState({ configurable: { thread_id: runId } })).values as TeamState;
const json = async <T>(t: TeamEnv, file: string) => JSON.parse((await t.rt.store.readProjectFile(t.projectId, file))!.toString('utf8')) as T;
const kinds = (events: RunEvent[]) => events.filter((e) => e.type === 'interrupt').map((e) => (e as Extract<RunEvent, { type: 'interrupt' }>).kind);
const approve: ResumeValue = { kind: 'approve_copy', action: 'approve', version: 1, edits: [] };
const pick = (conceptId: string): ResumeValue => ({ kind: 'pick_concept', action: 'pick', conceptId });
/** What the agent read last before this call, its text parts only. */
const lastOf = (call: Parameters<typeof said>[0]) => {
  const c = call.at(-1)!.content;
  return typeof c === 'string' ? c : c.map((p) => (p.type === 'text' ? (p as { text: string }).text : '')).join('\n');
};
const lastCard = (events: RunEvent[]) => events.filter((e) => e.type === 'interrupt').at(-1);

const message = (m: string, attachParts: string[] = []) => turn('message_content', { slideId: 'p2', message: m, attachParts });
const ASK = 'The page reads well, but the proof line runs over two lines at 72px and pushes the places together. I tried a smaller size and it looked weak. Could the proof be shorter, about six words, with the same meaning?';
const ANSWER = 'Yes: a shorter proof keeps the meaning and the fact behind it. I saved it as the new t1, so the litres stay exact. Keep the tap first, as before; the proof can stay small.';
const shorterProof = (line: string) => saveTexts([text('t1', line, { factIds: ['f2'] }), ...tapSlide().texts.slice(1)]);

test('three drafts at once, a conversation in two of them that changes their words differently, the first finished and saved', async () => {
  const [mine, theirs] = ['A closed day saved 40 litres', 'In one closed day it saved 40 litres'];
  const scripts = scriptRoute({
    'draft:c1': [cover(), draw(), message(ASK, ['n10002']), draw({ review: REVIEW, html: tapPage({ line: mine }) }), submit(), submit()],
    'content:c1': [shorterProof(mine), write(ANSWER)],
    'draft:c2': [cover(), draw(), message(ASK), draw({ review: REVIEW, html: tapPage({ line: theirs }) }), submit(), submit()],
    'content:c2': [shorterProof(theirs), write(ANSWER)],
  });
  const t = await teamEnv(WORDS, { scripts });
  try {
    const { runId, status } = await start(t);
    expect(status, JSON.stringify(t.events.filter((e) => e.type === 'error'))).toBe('done');
    expect(scripts.left()).toEqual({});
    const s = await stateOf(t, runId);
    const proof = (id: string) => s.talks[id]!.words.storyline.slides[1]!.texts.find((x) => x.id === 't1')!.text;
    // Each draft keeps its own words: what one content agent saved never reached another draft.
    expect([proof('c1'), proof('c2'), proof('c3')]).toEqual([mine, theirs, 'Closed for a day, it saved 40 litres']);
    expect(s.talks.c3!.words.storyline.version).toBe(1);
    expect((await json<Storyline>(t, 'concepts/c2/words/storyline.json')).slides[1]!.texts[0]!.text).toBe(theirs);
    for (const id of ['c1', 'c2', 'c3']) expect(s.branches[id], id).toMatchObject({ status: 'ready' });
    expect(s.drafts.c1).toMatchObject({ submitted: true, draws: 5, exchanges: 1, wordsChanged: [{ id: 't1', before: 'Closed for a day, it saved 40 litres', after: mine }], polish: { stopped: 'done', submitted: true } });

    // What the content agent received: the designer's message, the page as code sees it, the part it pointed to, the picture.
    const asked = agentCalls(t).find((m) => said(m).includes('working on direction c1'))!;
    const received = lastOf(asked);
    for (const part of [ASK, 'Message m2 from the designer, working on direction c1', 'about slide p2, version 1 (its picture is attached)', '## Not on slide p2 yet\nEvery text is on it.', '## Parts the designer points to\n- n10002 "Headline", headline: "One tap feeds three places"', 'conversation 1 of at most 3', 'the user is asked nothing now']) expect(received).toContain(part);
    expect(JSON.stringify(asked.at(-1)!.content)).toContain('image_url');
    // What the designer received back: the answer, what changed in the words, and the words it is now checked against.
    const back = lastOf(callsIn(t, 'draft', 'c1')[3]!);
    for (const part of ['Reply m3 from the content agent to your message m2', ANSWER, `[t1] "Closed for a day, it saved 40 litres" is now "${mine}"`, '## The words now (version 2)', 'You can write to the content agent 2 more times']) expect(back).toContain(part);
    expect(s.talks.c1!.messages.map((m) => [m.id, m.from, m.replyTo])).toEqual([['m1', 'content', null], ['m2', 'design', 'm1'], ['m3', 'content', 'm2']]);
    expect(t.events.filter((e) => e.type === 'agent_message' && e.branch).map((e) => (e as Extract<RunEvent, { type: 'agent_message' }>).branch)).toEqual(expect.arrayContaining(['c1', 'c1', 'c2', 'c2']));

    // In batch mode the first look goes on: it is finished and saved with its words, and the user is told what changed.
    expect(t.events.filter((e) => e.type === 'polish_started').map((e) => (e as { branch: string }).branch).sort()).toEqual(['c1']);
    expect(t.events.filter((e) => e.type === 'polish_done')).toHaveLength(1);
    expect(callsIn(t, 'polish', 'c1').map(lastOf)[0]).toContain('Final review of direction c1. It goes on to be finished. All 4 slides are drawn now');
    expect(s.chosenConceptId).toBe('c1');
    expect(await json(t, CONCEPT_FILE)).toMatchObject({ id: 'c1' });
    expect(s.storyline!.slides[1]!.texts[0]!.text).toBe(mine);
    expect((await json<Storyline>(t, 'source/storyline.json')).slides[1]!.texts[0]!.text).toBe(mine);
    expect(await json(t, 'source/brief.json')).toMatchObject({ mustInclude: ['40 litres'] });
    const note = t.events.filter((e) => e.type === 'message_delta').map((e) => (e as { text: string }).text).join('');
    expect(note).toContain(`Words changed during design (your approved words are in the hand-over):\n- [t1] "Closed for a day, it saved 40 litres" is now "${mine}"`);

    const metrics = (await readRunMetrics(t.rt.store, t.projectId, runId))!;
    expect(metrics.team!.drafts.find((d) => d.conceptId === 'c1')).toEqual({ conceptId: 'c1', draws: 5, edits: 0, exchanges: 1, messages: 2, wordsChanged: 1, refusedSubmits: 1, submitted: true, stopped: 'done', polishStopped: 'done' });
    expect(metrics.team!.drafts.find((d) => d.conceptId === 'c3')).toMatchObject({ exchanges: 0, messages: 0, wordsChanged: 0 });
    expect(metrics.timings.afterPickMs).not.toBeNull();
    const trace = await readTrace(t.rt.store, t.projectId, runId);
    expect(metrics.costUsd).toBeCloseTo(trace.reduce((a, x) => a + x.usd, 0), 9);
    expect(trace.filter((x) => x.node === 'content_agent' && x.branch === 'c2')).toHaveLength(2);
    // No picture bytes in the saved state.
    expect(JSON.stringify(s)).not.toMatch(/data:image|"type":"Buffer"/);
  } finally { await t.cleanup(); }
});

test('the third conversation is the last, also in the polish; a thin message is sent back once', async () => {
  const reply = 'I read your message and the words stay as they are: the meaning is right and the facts are exact. Please solve the space with the layout; I will not add words to fill it.';
  const scripts = scriptRoute({
    'draft:c1': [cover(), draw(), message('Shorter, please.'), message('Shorter, please.'), message(ASK), message(ASK), message(ASK), submit(), submit()],
    'content:c1': [write(reply), write(reply), write(reply)],
    'polish:c1': [message(ASK), submit()],
  });
  const t = await teamEnv(WORDS, { scripts });
  try {
    const { runId, status } = await start(t);
    expect(status).toBe('done');
    expect(scripts.left()).toEqual({});
    const calls = callsIn(t, 'draft', 'c1').map(lastOf);
    expect(calls[3]).toContain('Not sent: this says too little for a colleague who cannot see your screen.');
    expect(calls[4]).toContain('You can write to the content agent 2 more times');
    expect(calls[6]).toContain('That was your last conversation with the content agent for this look');
    expect(calls[7]).toContain('Not sent: you had 3 conversations with the content agent for this look, which is the limit.');
    const s = await stateOf(t, runId);
    expect(s.talks.c1!.messages.filter((m) => m.from === 'design').map((m) => m.text)).toEqual(['Shorter, please.', ASK, ASK]);
    // The polish goes on with the same count.
    const polish = callsIn(t, 'polish', 'c1').map(lastOf);
    expect(polish[0]).toContain('Your conversations with the content agent for this look are used up');
    expect(polish[1]).toContain('Not sent: you had 3 conversations');
    expect(s.drafts.c1).toMatchObject({ exchanges: 3 });
  } finally { await t.cleanup(); }
});

test('the content agent refuses to invent a number: its refused words never reach the draft, and the designer hears why', async () => {
  const ask = 'The proof says one day, and the page has room for a second, bigger number at the bottom. A weekly figure would make the saving feel real. Can you give me how many litres a week that is?';
  const no = 'No: the notes only say one closed day saved 40 litres, and a weekly number would be a guess. I tried it and the check refused it. Keep the one day; the tap is the point, not the total.';
  const scripts = scriptRoute({
    'draft:c1': [cover(), draw(), message(ask), submit(), submit()],
    'content:c1': [saveTexts([...tapSlide().texts, text('t2', 'It saves 280 litres a week')]), write(no)],
  });
  const t = await teamEnv(WORDS, { scripts });
  try {
    const { runId, status } = await start(t);
    expect(status).toBe('done');
    const refused = lastOf(agentCalls(t).filter((m) => said(m).includes('working on direction c1'))[1]!);
    expect(refused).toContain('Not saved.');
    expect(refused).toContain('280');
    const back = lastOf(callsIn(t, 'draft', 'c1')[3]!);
    expect(back).toContain('Nothing: the words are as they were (version 1).');
    expect(back).toContain('## Proposed, but refused by the checks, so not in the words');
    const s = await stateOf(t, runId);
    expect(s.talks.c1!.words.storyline.version).toBe(1);
    expect(s.storyline!.slides[1]!.texts.map((x) => x.id)).toEqual(['t1', 'l1', 'l2']);
  } finally { await t.cleanup(); }
});

test('a question during the polish pauses the run; after a restart the answer goes on, and nothing is paid twice', async () => {
  const question = turn('ask_user', { question: 'How many litres does the tap give in a week?', reason: 'the designer wants a weekly number' });
  const answered = 'Thanks to your answer the weekly figure is now a fact from you, but it is a different point from the one day, so I would not put it on this page. The words stay as they were.';
  const scripts = scriptRoute({ 'polish:c1': [message('The polished page has calm room under the proof line. A weekly figure would make the saving concrete, if the user knows it; can you find out? About six words fit.'), submit()], 'content:c1': [question, write(answered)] });
  const t = await teamEnv(WORDS, { scripts });
  const { runId } = await start(t, 'interactive');
  expect((await resumeRun(t.rt, runId, approve, t.sink)).status).toBe('interrupted');
  expect((await resumeRun(t.rt, runId, pick('c1'), t.sink)).status).toBe('interrupted');
  expect(kinds(t.events)).toEqual(['approve_copy', 'pick_concept', 'question']);
  expect(lastCard(t.events)).toMatchObject({ data: { question: 'How many litres does the tap give in a week?' } });
  // A new process.
  forgetBudget(runId);
  const again = await teamEnv([], { workspace: t.root, scripts });
  try {
    expect((await resumeRun(again.rt, runId, { kind: 'question', answer: 'About 280 litres a week.' }, again.sink)).status).toBe('done');
    expect(scripts.left()).toEqual({});
    // Only what came after the question was paid in the new process: one answer, one submit.
    expect(agentCalls(again)).toHaveLength(1);
    expect(callsIn(again, 'polish', 'c1')).toHaveLength(1);
    expect(lastOf(agentCalls(again)[0]!)).toContain('[p1] About 280 litres a week.');
    const s = await stateOf(again, runId);
    expect(s.talks.c1!.words.sources.map((x) => [x.id, x.label ?? null])).toEqual([['s1', null], ['s2', 'Your answer']]);
    expect(s.sources.map((x) => x.id)).toEqual(['s1', 's2']);
    const trace = await readTrace(again.rt.store, t.projectId, runId);
    expect(s.costs.reduce((a, c) => a + c.usd, 0)).toBeCloseTo(trace.reduce((a, x) => a + x.usd, 0), 9);
  } finally { await again.cleanup(); await t.cleanup(); }
});

test('a question noted during a draft is asked after the pick, and the content agent changes the words before the other slides are drawn', async () => {
  const q = { question: 'Did closing the tap change anything in the garden?', reason: 'a real effect' };
  const ask = 'The comparison of the garden bed needs something to show on the dry side. Is there anything the user saw in the garden when the tap was closed? I could draw it with one small icon per side.';
  const meanwhile = 'Nothing in the notes says what happened in the garden, so do not draw an effect. I noted a question for the user; until then keep both sides plain and let the labels carry them.';
  const after = 'The user says the lawn went yellow at the edges. That is their own experience, so the dry side can show a yellow lawn edge. The words stay; it is a picture, not a claim.';
  const script = () => ({ 'draft:c1': [cover(), draw(), message(ask), submit(), submit()], 'content:c1': [turn('ask_user', q), write(meanwhile), write(after)], 'polish:c1': [submit()] });
  const scripts = scriptRoute(script());
  const t = await teamEnv(WORDS, { scripts });
  try {
    const { runId } = await start(t, 'interactive');
    expect((await resumeRun(t.rt, runId, approve, t.sink)).status).toBe('interrupted');
    // Nobody was asked while the drafts ran: the question was noted.
    expect(kinds(t.events)).toEqual(['approve_copy', 'pick_concept']);
    expect(lastOf(agentCalls(t).filter((m) => said(m).includes('working on direction c1'))[1]!)).toContain('Not asked now: three drafts are made at the same time');
    expect((await resumeRun(t.rt, runId, pick('c1'), t.sink)).status).toBe('interrupted');
    expect(lastCard(t.events)).toMatchObject({ kind: 'question', data: q });
    expect((await resumeRun(t.rt, runId, { kind: 'question', answer: 'The lawn went yellow at the edges.' }, t.sink)).status).toBe('done');
    expect(scripts.left()).toEqual({});
    const first = lastOf(agentCalls(t).filter((m) => said(m).includes('The user picked direction c1'))[0]!);
    expect(first).toContain('The lawn went yellow at the edges.');
    const polish = lastOf(callsIn(t, 'polish', 'c1')[0]!);
    expect(polish).toMatch(/^Final review of direction c1\. The user picked it/);
    expect(polish).toContain(after);
    // The answer was read before the first of the other slides was drawn.
    const order = t.events.flatMap((e) => (e.type === 'agent_message' && e.message.text === after ? ['answer'] : e.type === 'step_started' && e.node === 'slide' ? ['slide'] : []));
    expect(order).toEqual(['answer', 'slide', 'slide']);
    const s = await stateOf(t, runId);
    expect(s.talks.c1!.afterPick).toMatchObject({ question: q.question });
    expect(s.sources.at(-1)).toMatchObject({ label: 'Your answer' });
  } finally { await t.cleanup(); }
  // In batch mode nobody can answer: the designer hears that the question was not asked.
  const batch = await teamEnv(WORDS, { scripts: scriptRoute(script()) });
  try {
    expect((await start(batch)).status).toBe('done');
    expect(kinds(batch.events)).toEqual([]);
    expect(lastOf(callsIn(batch, 'polish', 'c1')[0]!)).toContain(`The content agent wanted to ask the user "${q.question}", but it could not be asked`);
  } finally { await batch.cleanup(); }
});

test('a server stop in the middle of a draft: the run is stopped, continues from its last step, and repeats no finished call', async () => {
  const mark = '<svg data-role="decoration" data-name="Ripple" viewBox="0 0 10 10" style="position:absolute;left:0;top:0;width:10px;height:10px"><circle cx="5" cy="5" r="4.25" fill="var(--accent)"/></svg>';
  const scripts = scriptRoute({ 'draft:c2': [cover(), draw(), draw({ review: REVIEW, html: tapPage({ body: mark }) }), submit(), submit()] });
  const m = fakeMeasurer();
  let stop: (() => Promise<void>) | null = null;
  const measurer = { ...m, screenshot: async (html: string, opts?: { hideText?: boolean; onlyText?: boolean }) => { if (stop && html.includes('4.25')) { const s = stop; stop = null; await s(); } return m.screenshot(html, opts); } };
  const t = await teamEnv(WORDS, { scripts, measurer });
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    // The process dies while the second page of draft c2 is photographed: its AI call is saved, its tool is not.
    stop = async () => { const r = (await activeRun(t.rt.store, t.projectId))!; await cancelRun(t.rt, r.runId); };
    const { runId, status } = await start(t);
    expect(status).toBe('cancelled');
    // Steps still running in the background end at their next AI call: after a while, c2 has still made only its three.
    await new Promise((r) => setTimeout(r, 500));
    const before = Object.fromEntries(['c1', 'c2', 'c3'].map((id) => [id, callsIn(t, 'draft', id).length]));
    expect(before.c2).toBe(3);
    const record = (await readRunRecord(t.rt.store, t.projectId, runId))!;
    await t.rt.store.writeProjectFile(t.projectId, `runs/${runId}/run.json`, JSON.stringify({ ...record, status: 'running' }));
    // A new process: the run is marked stopped, nothing continues by itself.
    forgetBudget(runId);
    const again = await teamEnv([], { workspace: t.root, scripts, measurer: fakeMeasurer() });
    try {
      expect(await recoverRuns(again.rt)).toEqual({ interrupted: 0, stopped: 1 });
      expect(await readRunRecord(again.rt.store, t.projectId, runId)).toMatchObject({ status: 'stopped' });
      expect(again.fake.calls).toHaveLength(0);
      await expect(resumeRun(again.rt, runId, approve, again.sink)).rejects.toBeInstanceOf(ResumeError);
      expect((await continueRun(again.rt, runId, again.sink)).status).toBe('done');
      await expect(continueRun(again.rt, runId, again.sink)).rejects.toMatchObject({ status: 409, body: { error: 'not_stopped' } });
      // Version 2, drawn before the stop, is kept: c2 goes on with its next AI call. The drafts that had finished are not touched.
      expect(scripts.left()).toEqual({});
      expect(callsIn(again, 'draft', 'c2')).toHaveLength(2);
      // Every draft made exactly the calls it makes without a stop (two draws, a refused submit, submit; c2 draws once more),
      // however far each had come when the stop came: none was asked twice.
      const total = (id: string) => before[id]! + callsIn(again, 'draft', id).length;
      expect([total('c1'), total('c2'), total('c3')]).toEqual([4, 5, 4]);
      const s = await stateOf(again, runId);
      expect(s.drafts.c2!.versions.map((v) => `${v.slideId}.${v.n}`)).toEqual(['p1.1', 'p2.1', 'p2.2']);
      expect(await readRunRecord(again.rt.store, t.projectId, runId)).toMatchObject({ status: 'done', restarts: 1 });
      const trace = await readTrace(again.rt.store, t.projectId, runId);
      expect((await readRunMetrics(again.rt.store, t.projectId, runId))!.costUsd).toBeCloseTo(trace.reduce((a, x) => a + x.usd, 0), 9);
    } finally { await again.cleanup(); }
  } finally { error.mockRestore(); await t.cleanup(); }
});

test('one failed draft leaves two; the cost cap ends every draft with its best version', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const t = await teamEnv(WORDS, { scripts: scriptRoute({ 'draft:c2': [new Error('model exploded')] }) });
  try {
    const { runId, status } = await start(t);
    expect(status).toBe('done');
    const s = await stateOf(t, runId);
    expect(s.branches.c2).toMatchObject({ status: 'failed', reason: 'no slide was made: the draft broke off: model exploded' });
    expect(s.chosenConceptIds).toEqual(['c1', 'c3']);
    expect(s.drafts.c2!.polish).toBeNull();
    expect(t.events.filter((e) => e.type === 'polish_started').map((e) => (e as { branch: string }).branch).sort()).toEqual(['c1']);
    expect(await json(t, CONCEPT_FILE)).toMatchObject({ id: 'c1' });
  } finally { await t.cleanup(); }

  const capped = await teamEnv(WORDS);
  try {
    let n = 0;
    const step = capped.rt.models.step.bind(capped.rt.models);
    // After the first two slides of look c1, the run has spent everything it may.
    capped.rt.models.step = async (ctx, args) => {
      if (ctx.node === 'design_agent' && ctx.branch === 'c1' && ++n === 3) ctx.budget!.add({ node: 'x', model: 'x', inputTokens: 0, outputTokens: 0, usd: COST_CAP_USD, ms: 0 });
      return step(ctx, args);
    };
    const { runId, status } = await start(capped);
    expect(status).toBe('done');
    const s = await stateOf(capped, runId);
    // The other slides are never missing: their words are set plainly, tried once only, and the user is told.
    expect(s.drafts.c1).toMatchObject({ stopped: 'cost', used: { p1: 1, p2: 1, p3: 1, p4: 1 }, plain: ['p3', 'p4'], polish: { stopped: 'cost', submitted: false } });
    expect(s.slides['c1/p3']).toMatchObject({ tries: 1, current: null, stopped: 'cost' });
    expect(s.branches.c1!.reason).toContain('the run reached its cost cap');
    expect(capped.events.filter((e) => e.type === 'error').map((e) => (e as Extract<RunEvent, { type: 'error' }>).error.message)).toEqual(expect.arrayContaining([expect.stringMatching(/^Slide 3 could not be designed \(the run reached its cost cap.*Its words are set plainly/)]));
    expect((await capped.rt.store.loadDesign(capped.projectId)).pages).toHaveLength(4);
    expect(await json(capped, CONCEPT_FILE)).toMatchObject({ id: 'c1' });
  } finally { error.mockRestore(); await capped.cleanup(); }
});

test('"three more" plans new directions after the shown ones; only the picked one is polished', async () => {
  const t = await teamEnv(WORDS);
  try {
    const { runId } = await start(t, 'interactive');
    expect((await resumeRun(t.rt, runId, approve, t.sink)).status).toBe('interrupted');
    expect((await resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'more' }, t.sink)).status).toBe('interrupted');
    const s1 = await stateOf(t, runId);
    expect(s1.concepts.map((c) => c.id)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
    expect(Object.keys(s1.branches).sort()).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
    const card = t.events.filter((e) => e.type === 'interrupt').at(-1) as Extract<RunEvent, { type: 'interrupt' }>;
    expect((card.data as { concepts: unknown[] }).concepts).toHaveLength(6);
    const planned = t.fake.calls.filter((m) => lastOf(m).includes('asks for three more'));
    expect(planned).toHaveLength(1);
    expect(lastOf(planned[0]!)).toContain('- One tap in the middle with a pipe to each place');
    expect((await resumeRun(t.rt, runId, pick('c5'), t.sink)).status).toBe('done');
    const s = await stateOf(t, runId);
    expect(Object.entries(s.drafts).filter(([, d]) => d.polish).map(([id]) => id)).toEqual(['c5']);
    expect(await json(t, CONCEPT_FILE)).toMatchObject({ id: 'c5' });
  } finally { await t.cleanup(); }
});

test('a text the designer made up is blocked with a pointer to the content agent, until its conversations are used up', async () => {
  const caption = '<p data-name="Caption" data-role="body" style="position:absolute;left:64px;top:1050px;width:952px;font-size:34px;color:var(--ink)">Where all of the water goes today</p>';
  const madeUp = draw({ review: REVIEW, html: tapPage({ body: caption }) });
  const reply = 'I read your message and the words stay as they are: the meaning is right and the facts are exact. Please solve the space with the layout; I will not add words to fill it.';
  const scripts = scriptRoute({
    'draft:c1': [cover(), madeUp, submit(), message(ASK), message(ASK), message(ASK), madeUp, submit(), draw(), submit(), submit()],
    'content:c1': [write(reply), write(reply), write(reply)],
  });
  const t = await teamEnv(WORDS, { scripts });
  try {
    expect((await start(t)).status).toBe('done');
    expect(scripts.left()).toEqual({});
    // A page's result is the tool's text, then its picture in a message of its own.
    const read = callsIn(t, 'draft', 'c1').map((m) => said(m.slice(-2)));
    const pointer = 'ask the content agent with message_content, saying what the text is for and how much room it has';
    expect(read[2]).toContain('"Where all of the water goes today" is not in the approved words.');
    expect(read[2]).toContain(pointer);
    expect(read[3]).toContain('p2, version 1:');
    expect(read[3]).toContain(pointer);
    // After the third conversation the pointer is gone: there is nobody left to ask.
    expect(read[7]).toContain('"Where all of the water goes today" is not in the approved words.');
    expect(read[7]).not.toContain(pointer);
    expect(read[8]).not.toContain(pointer);
  } finally { await t.cleanup(); }
});

test('a number split from its sentence keeps the sentence\'s fact in the claim check; an approved source line becomes a source line', async () => {
  const source = text('s1', 'Source: our own tap notes', { kind: 'source', factIds: ['f2'] });
  const split = tapPage({
    line: 'Closed for a day, it saved',
    body: '<p data-name="Litres" data-role="title" style="position:absolute;left:64px;top:1060px;width:952px;font-size:48px;color:var(--ink)">40 litres</p>'
      + '<p data-name="Notes" data-role="label" style="position:absolute;left:64px;top:1160px;width:952px;font-size:28px;color:var(--ink)">Source: our own tap notes</p>',
  });
  const scripts = scriptRoute({ 'draft:c1': [cover(), draw({ review: REVIEW, html: split }), submit(), submit()] });
  const t = await teamEnv([saveFacts(), saveTexts([...tapSlide().texts, source]), write(LETTER)], { scripts });
  try {
    const { runId, status } = await start(t);
    expect(status).toBe('done');
    expect(scripts.left()).toEqual({});
    const design = await t.rt.store.loadDesign(t.projectId);
    const nodes = design.pages.flatMap((p) => [...walkNodes(p.root)]) as (Node & { runs?: { text: string }[] })[];
    const named = (name: string) => nodes.find((n) => n.name === name)!;
    expect(named('Notes').role).toBe('source');
    // "40 litres" alone is a piece of t1, which the page shows in full: it carries t1's fact, so code does not call it unsupported.
    expect(design.claims.find((c) => c.nodeId === named('Litres').id)).toMatchObject({ factIds: ['f2'] });
    const claims = await json<{ texts: { text: string; verdict: string; factIds: string[] }[] }>(t, 'checks/claims.json');
    expect(claims.texts.find((x) => x.text === '40 litres')).toMatchObject({ factIds: ['f2'], verdict: expect.not.stringMatching(/unsupported|overstated/) });
    // A piece of a text the page does not show in full gets no fact: it stands alone.
    const page = design.pages[1]!;
    const root = page.root as Node & { children: Node[] };
    const withoutRest = { ...design, pages: [{ ...page, root: { ...root, children: root.children.filter((n) => n.name !== 'Proof') } as typeof page.root }] };
    expect(claimsOf(withoutRest, pageWords((await stateOf(t, runId)).storyline!, 'p2')).claims.find((c) => c.nodeId === named('Litres').id)).toBeUndefined();
  } finally { await t.cleanup(); }
});

test('time lost on a dead connection is not the designer\'s: it hears nothing of it (paid run C2, 2026-12-24)', async () => {
  const scripts = scriptRoute({ 'draft:c1': [cover(), draw(), submit(), submit()] });
  const t = await teamEnv(WORDS, { scripts });
  const real = Date.now.bind(Date);
  let ahead = 0;
  const now = vi.spyOn(Date, 'now').mockImplementation(() => real() + ahead);
  try {
    let n = 0;
    const step = t.rt.models.step.bind(t.rt.models);
    // The answer itself is quick (cost.ms); everything before it was failed tries.
    t.rt.models.step = async (ctx, args) => { if (ctx.node === 'design_agent' && ctx.branch === 'c1' && ++n === 1) ahead = TEAM_LIMITS.draftMs + 1; return step(ctx, args); };
    expect((await start(t)).status).toBe('done');
    expect(callsIn(t, 'draft', 'c1').map((m) => said(m)).join()).not.toContain('Your time is up');
  } finally { now.mockRestore(); await t.cleanup(); }
});

test('when the time is up the designer hears it; a first submit with one step left is taken without the hard look', async () => {
  const ripple = '<svg data-role="decoration" data-name="Ripple" viewBox="0 0 10 10" style="position:absolute;left:0;top:0;width:10px;height:10px"><circle cx="5" cy="5" r="4" fill="var(--accent)"/></svg>';
  const scripts = scriptRoute({ 'draft:c1': [cover(), draw(), draw({ review: REVIEW, html: tapPage({ body: ripple }) }), submit()] });
  const t = await teamEnv(WORDS, { scripts });
  const real = Date.now.bind(Date);
  let ahead = 0;
  const now = vi.spyOn(Date, 'now').mockImplementation(() => real() + ahead);
  try {
    let n = 0;
    const step = t.rt.models.step.bind(t.rt.models);
    // Draft c1's time runs out while it draws its second page (its third AI call).
    t.rt.models.step = async (ctx, args) => { if (ctx.node === 'design_agent' && ctx.branch === 'c1' && callsIn(t, 'draft', 'c1').length && ++n === 2) { const r = await step(ctx, args); ahead = TEAM_LIMITS.draftMs + 1; return { ...r, cost: { ...r.cost, ms: r.cost.ms + ahead } }; } return step(ctx, args); };
    const { runId, status } = await start(t);
    expect(status).toBe('done');
    expect(scripts.left()).toEqual({});
    const read = callsIn(t, 'draft', 'c1').map((m) => said(m.slice(-2)));
    expect(read[3]).toContain('Your time is up: finish now. 2 steps left.');
    // The submit after it has one step left after it: too few to act on a hard look, so the page is taken.
    expect(read).toHaveLength(4);
    const s = await stateOf(t, runId);
    expect(s.drafts.c1).toMatchObject({ submitted: true, stopped: 'done', used: { p1: 1, p2: 2 } });
  } finally { now.mockRestore(); await t.cleanup(); }
});

test('the approved source line of a slide\'s facts must be on it, above the footer; the footer itself is renamed and its brand word allowed', async () => {
  const source = text('s1', 'Source: our own tap notes', { kind: 'source', required: false, factIds: ['f2'] });
  const line = '<p data-name="Source" data-role="label" style="position:absolute;left:64px;top:1174px;width:952px;font-size:24px;color:var(--ink)">Source: our own tap notes</p>';
  const inside = FOOTER.replace('2/4', 'Source: our own tap notes');
  const scripts = scriptRoute({ 'draft:c1': [cover(), draw(), draw({ review: REVIEW, html: tapPage({ footer: inside }) }), draw({ review: REVIEW, html: tapPage({ body: line, footer: FOOTER.replace('Page footer', 'Footer') }) }), submit(), submit()] });
  const t = await teamEnv([saveFacts(), saveTexts([...tapSlide().texts, source]), write(LETTER)], { scripts });
  try {
    const { runId, status } = await start(t);
    expect(status).toBe('done');
    expect(scripts.left()).toEqual({});
    const mine = (await stateOf(t, runId)).drafts.c1!.versions.filter((v) => v.slideId === 'p2');
    expect(mine.map((v) => v.blocked)).toEqual([
      [expect.stringContaining('The page shows facts from a source but not where they come from: put the source line "Source: our own tap notes" on the page')],
      [expect.stringContaining('The source line stands inside the footer, which is copied to every slide')],
      [],
    ]);
    expect(mine[2]!.added).toEqual([]); // the brand and the page number are footer words, not labels of the agent's own
    const design = await t.rt.store.loadDesign(t.projectId);
    const footers = design.pages.map((page) => [...walkNodes(page.root)].filter((n) => /footer/i.test(n.name ?? '')).map((n) => n.name));
    expect(footers).toEqual([[], ['Page footer'], ['Page footer'], []]);
    expect(JSON.stringify(design.pages[2])).not.toContain('Source: our own tap notes');
  } finally { await t.cleanup(); }
});
