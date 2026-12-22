import type { BaseMessage } from '@langchain/core/messages';
import { expect, test, vi } from 'vitest';
import type { FactsLlm, RunEvent } from '@vb/schema';
import { testEnv, type TestEnv } from '../../test/helpers.ts';
import { fakeMeasurer } from '../../test/fakeMeasurer.ts';
import { briefLlm, conceptsLlm, designLlm } from '../../test/graphState.ts';
import type { FakeResponse } from '../models/fake.ts';
import { buildGenerationGraph } from './graph.ts';
import { readTrace } from '../trace/trace.ts';
import { ResumeError, activeRun, cancelRun, readRunRecord, recoverRuns, resumeRun, startRun } from './runs.ts';

// Whole runs with several branches (vb4 P2.6 adds a self-critique step per branch): ~1–2 s alone, but over 5 s when the
// full suite runs on a loaded machine.
vi.setConfig({ testTimeout: 20_000 });

const NOTES = 'A 2026 survey of office workers found 62% reuse the same password at work.';
const factsLlm: FactsLlm = {
  facts: [{ claim: '62% reuse passwords', quote: '62% reuse the same password', sourceId: 's1', paragraphId: 'p1' }],
  conflicts: [], sourceRoles: [{ sourceId: 's1', role: 'original' }],
};
const userText = (m: BaseMessage[]) => m.map((x) => String(x.content)).join('\n');
const isDesign = (m: BaseMessage[]) => /Design this single post|Design the cover only/.test(userText(m));
/** The generation branch's visual review (SYSTEM-CHANGES §6): a passing review, so concepts are ready on the first draft. */
const isReview = (m: BaseMessage[]) => userText(m).includes('Mode: generation');
const passReview = { scores: { hierarchy: 4, focus: 4, balance: 4, typography: 4, spacing: 4, polish: 4 }, findings: [], summary: 'Clean.' };

/** The self-critique of each first draft (vb4 P2.6): nothing to change. */
const isRevise = (m: BaseMessage[]) => userText(m).includes('## This task: look at your page and make it better');
const keepPage = { critique: ['Nothing a designer would change.'], verdict: 'keep', pages: [], usedFactIds: [] };

/** The claim check after the save: one answer for any design; code judges the numbers. */
const isClaims = (m: BaseMessage[]) => userText(m).includes('You check the words of one social post design');
const noClaims = { texts: Array.from({ length: 30 }, (_, i) => ({ partId: `n${i + 1}`, verdict: 'framing', reason: 'states no fact', suggestion: null })), missingItems: [], mustIncludeMissing: [] };

/** Designs are answered by content (branches run in parallel); `failIdea` makes that concept's design throw. */
async function env(queue: FakeResponse[], failIdea?: string): Promise<TestEnv & { sink: { emit(e: RunEvent): void } }> {
  const e = await testEnv({
    responses: queue, measurer: fakeMeasurer(),
    route: (m) => (isRevise(m) ? keepPage : isReview(m) ? passReview : isClaims(m) ? noClaims : isDesign(m) ? (failIdea && userText(m).includes(failIdea) ? new Error('model exploded') : designLlm()) : undefined),
  });
  return { ...e, sink: { emit: (ev: RunEvent) => { e.events.push(ev); } } };
}
const input = { kind: 'notes' as const, text: NOTES, format: 'single' as const };
const interrupts = (events: RunEvent[]) => events.filter((e): e is Extract<RunEvent, { type: 'interrupt' }> => e.type === 'interrupt');
const lastInterrupt = (events: RunEvent[]) => interrupts(events).at(-1)!;
const approve = { kind: 'approve_brief' as const, brief: { audience: 'Office workers', coreMessage: 'One leaked password unlocks every account you reuse it on.' }, facts: [{ id: 'f1', approved: true, claim: '62% reuse passwords' }] };
type PickData = { concepts: { id: string; idea: string; strategy: string; direction?: string; status: string; thumbnail: string; reason?: string }[] };

test('happy path with fakes: interrupts at approve_brief, resume -> 3 concept_ready events -> interrupt pick_concept', async () => {
  const t = await env([briefLlm(), factsLlm, conceptsLlm()]);
  try {
    const started = await startRun(t.rt, { projectId: t.projectId, input, mode: 'interactive', sink: t.sink });
    expect(started.status).toBe('interrupted');
    const brief = lastInterrupt(t.events);
    expect(brief.kind).toBe('approve_brief');
    expect(brief.data).toMatchObject({
      brief: { coreMessage: 'One leaked password unlocks every account you reuse it on.' },
      facts: [{ id: 'f1', quote: '62% reuse the same password', approved: true }], conflicts: [], dropped: [],
      sources: [{ id: 's1', label: 'Your notes' }],
    });
    expect(await readRunRecord(t.rt.store, t.projectId, started.runId)).toMatchObject({ status: 'interrupted', interrupt: { kind: 'approve_brief' }, mode: 'interactive' });
    expect(t.events.filter((e) => e.type === 'step_done').map((e) => (e as { node: string }).node)).toEqual(['ingest', 'brief', 'facts']);

    t.events.length = 0;
    expect((await resumeRun(t.rt, started.runId, approve, t.sink)).status).toBe('interrupted');
    const ready = t.events.filter((e) => e.type === 'concept_ready');
    expect(ready.map((e) => (e as { conceptId: string }).conceptId).sort()).toEqual(['c1', 'c2', 'c3']);
    expect(ready[0]).toMatchObject({ thumbnail: expect.stringMatching(new RegExp(`^/files/projects/${t.projectId}/concepts/c\\d/render.png\\?v=[0-9a-f]{12}$`)) });
    const pick = lastInterrupt(t.events);
    expect(pick.kind).toBe('pick_concept');
    expect((pick.data as PickData).concepts.map((c) => [c.id, c.status])).toEqual([['c1', 'ready'], ['c2', 'ready'], ['c3', 'ready']]);
    // the picker shows each concept's direction in one line (vb4 P2.1)
    expect((pick.data as PickData).concepts[1]).toMatchObject({ direction: 'hero-number · light · A giant number beside a short label and a source line' });
    expect(ready.find((e) => (e as { conceptId: string }).conceptId === 'c2')).toMatchObject({ direction: 'hero-number · light · A giant number beside a short label and a source line' });
    for (const f of ['render.png', 'checks.json', 'design.json', 'lost.json', 'design.html', 'concept.json']) {
      expect(await t.rt.store.readProjectFile(t.projectId, `concepts/c2/${f}`), f).not.toBeNull();
    }

    t.events.length = 0;
    expect((await resumeRun(t.rt, started.runId, { kind: 'pick_concept', action: 'pick', conceptId: 'c2' }, t.sink)).status).toBe('done');
    const versions = await t.rt.store.listVersions(t.projectId);
    expect(versions.at(-1)).toMatchObject({ author: 'agent', label: 'Concept c2: Sixty two percent reuse logins at work' });
    expect(t.events.map((e) => e.type)).toEqual(expect.arrayContaining(['ops_applied', 'run_status']));
    expect(t.events.at(-1)).toEqual({ type: 'run_status', runId: started.runId, status: 'done' });
    expect((await t.rt.store.loadDesign(t.projectId)).claims[0]).toMatchObject({ factIds: ['f1'] });
    expect(await readRunRecord(t.rt.store, t.projectId, started.runId)).toMatchObject({ status: 'done' });
    // The words are checked right after the save, and the design's concept is kept for later edits.
    expect(t.events.filter((e) => e.type === 'step_done').map((e) => (e as { node: string }).node).slice(-2)).toEqual(['finalize', 'claim_check']);
    const read = async (f: string) => JSON.parse((await t.rt.store.readProjectFile(t.projectId, f))!.toString('utf8'));
    expect(await read('source/concept.json')).toMatchObject({ id: 'c2', family: 'hero-number', idea: 'Sixty two percent reuse logins at work' });
    const report = await read('checks/claims.json');
    expect(report.version).toBe(versions.at(-1)!.version);
    expect(report.texts.length).toBeGreaterThan(0);
    expect(report.texts.every((x: { by: string }) => x.by !== 'none')).toBe(true);
  } finally { await t.cleanup(); }
});

test('brief.missing interrupts at ask_question first; null answer skips', async () => {
  const t = await env([briefLlm({ missing: { question: 'Have you seen this at work?', reason: 'a story helps' } }), factsLlm]);
  try {
    const started = await startRun(t.rt, { projectId: t.projectId, input, mode: 'interactive', sink: t.sink });
    expect(lastInterrupt(t.events)).toEqual({ type: 'interrupt', kind: 'question', data: { question: 'Have you seen this at work?', reason: 'a story helps' } });
    expect(t.fake.calls).toHaveLength(1);
    await resumeRun(t.rt, started.runId, { kind: 'question', answer: null }, t.sink);
    expect(lastInterrupt(t.events).kind).toBe('approve_brief');
    expect(t.fake.calls).toHaveLength(2);
    expect(userText(t.fake.calls[1]!)).not.toContain('Your answer');
  } finally { await t.cleanup(); }
});

test('one branch throwing leaves 2 concepts and a failed status with reason', async () => {
  const t = await env([briefLlm(), factsLlm, conceptsLlm()], 'Sixty two percent');
  try {
    const { runId } = await startRun(t.rt, { projectId: t.projectId, input, mode: 'interactive', sink: t.sink });
    await resumeRun(t.rt, runId, approve, t.sink);
    expect(t.events.filter((e) => e.type === 'concept_ready')).toHaveLength(2);
    const cards = (lastInterrupt(t.events).data as PickData).concepts;
    expect(cards.map((c) => [c.id, c.status])).toEqual([['c1', 'ready'], ['c2', 'failed'], ['c3', 'ready']]);
    expect(cards[1]!.reason).toMatch(/model exploded/);
    expect(cards[1]!.thumbnail).toBe('');
    await expect(resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'pick', conceptId: 'c2' }, t.sink)).rejects.toMatchObject({ status: 400, body: { error: 'concept_not_ready' } });
  } finally { await t.cleanup(); }
});

test('"three more" twice produces c4-c6 then c7-c9 with excludeIdeas growing', async () => {
  const t = await env([briefLlm(), factsLlm, conceptsLlm(), conceptsLlm('more'), conceptsLlm('third')]);
  try {
    const { runId } = await startRun(t.rt, { projectId: t.projectId, input, mode: 'interactive', sink: t.sink });
    await resumeRun(t.rt, runId, approve, t.sink);
    await resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'more' }, t.sink);
    const second = userText(t.fake.calls.filter((c) => /Already shown to the user/.test(userText(c)))[0]!);
    expect(second).toContain('One key opens every door you own');
    expect((lastInterrupt(t.events).data as PickData).concepts.map((c) => c.id)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
    await resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'more' }, t.sink);
    const third = userText(t.fake.calls.filter((c) => /Already shown to the user/.test(userText(c)))[1]!);
    expect(third).toContain('Dominoes falling from one leak');
    expect(third).toContain('One key opens every door you own');
    const cards = (lastInterrupt(t.events).data as PickData).concepts;
    expect(cards.map((c) => c.id)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9']);
    expect(new Set(cards.map((c) => c.idea)).size).toBe(9);
    expect(cards.every((c) => c.status === 'ready')).toBe(true);
    // an early concept is still pickable
    expect((await resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'pick', conceptId: 'c1' }, t.sink)).status).toBe('done');
  } finally { await t.cleanup(); }
});

test('"three more" failing keeps the run waiting at the picker with the concepts already made (review)', async () => {
  const t = await env([briefLlm(), factsLlm, conceptsLlm(), new Error('model unavailable')]);
  try {
    const { runId } = await startRun(t.rt, { projectId: t.projectId, input, mode: 'interactive', sink: t.sink });
    await resumeRun(t.rt, runId, approve, t.sink);
    const out = await resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'more' }, t.sink);
    expect(out.status).toBe('interrupted');
    const last = lastInterrupt(t.events);
    expect(last.kind).toBe('pick_concept');
    expect((last.data as PickData).concepts.map((c) => c.id)).toEqual(['c1', 'c2', 'c3']);
    expect(t.events.some((e) => e.type === 'error' && /more concepts/.test(e.error.message))).toBe(true);
    expect((await resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'pick', conceptId: 'c2' }, t.sink)).status).toBe('done');
  } finally { await t.cleanup(); }
});

test('cancelling a run while it streams stops it: status stays cancelled and nothing is saved (review)', async () => {
  const t = await env([briefLlm(), factsLlm, conceptsLlm()]);
  try {
    let runId = '';
    const versionsBefore = (await t.rt.store.listVersions(t.projectId)).length;
    const sink = { emit: (e: RunEvent) => {
      t.events.push(e);
      if (e.type === 'run_status' && e.status === 'running') runId = e.runId;
      if (e.type === 'step_started' && e.node === 'concepts') void cancelRun(t.rt, runId);
    } };
    const out = await startRun(t.rt, { projectId: t.projectId, input, mode: 'batch', sink });
    expect(out.status).toBe('cancelled');
    expect((await readRunRecord(t.rt.store, t.projectId, out.runId))!.status).toBe('cancelled');
    expect(t.events.some((e) => e.type === 'concept_ready')).toBe(false);
    expect((await t.rt.store.listVersions(t.projectId)).length).toBe(versionsBefore);
  } finally { await t.cleanup(); }
});

test('state survives a new graph instance on the same sqlite file (restart) and resumes at pick_concept', async () => {
  const t = await env([briefLlm(), factsLlm, conceptsLlm()]);
  try {
    const { runId } = await startRun(t.rt, { projectId: t.projectId, input, mode: 'interactive', sink: t.sink });
    await resumeRun(t.rt, runId, approve, t.sink);
    const restarted = buildGenerationGraph(t.rt);
    const state = await restarted.getState({ configurable: { thread_id: runId } });
    expect(state.next).toEqual(['pick_concept']);
    const out = await resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'pick', conceptId: 'c3' }, t.sink, { graph: restarted });
    expect(out.status).toBe('done');
    expect((await t.rt.store.listVersions(t.projectId)).at(-1)!.label).toMatch(/^Concept c3: /);
  } finally { await t.cleanup(); }
});

test('batch mode runs to the end without interrupts', async () => {
  const t = await env([briefLlm({ missing: { question: 'Any story?', reason: 'helps' } }), factsLlm, conceptsLlm()]);
  try {
    const out = await startRun(t.rt, { projectId: t.projectId, input, mode: 'batch', scenarioAnswer: 'I was locked out in 2025', sink: t.sink });
    expect(out.status).toBe('done');
    expect(interrupts(t.events)).toEqual([]);
    expect(userText(t.fake.calls[1]!)).toContain('I was locked out in 2025');
    const graph = buildGenerationGraph(t.rt);
    const values = (await graph.getState({ configurable: { thread_id: out.runId } })).values;
    expect(values.chosenConceptIds).toEqual(['c1', 'c2', 'c3']);
    expect((await t.rt.store.listVersions(t.projectId)).at(-1)!.label).toMatch(/^Concept c1: /);
  } finally { await t.cleanup(); }
});

test('resume with an edited claim adding a number -> 400 claim_number_not_in_quote', async () => {
  const t = await env([briefLlm(), factsLlm, conceptsLlm()]);
  try {
    const { runId } = await startRun(t.rt, { projectId: t.projectId, input, mode: 'interactive', sink: t.sink });
    const edited = { ...approve, facts: [{ id: 'f1', approved: true, claim: '62% reuse passwords, up from 40%' }] };
    const err = await resumeRun(t.rt, runId, edited, t.sink).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ResumeError);
    expect(err).toMatchObject({ status: 400, body: { error: 'claim_number_not_in_quote', factId: 'f1' } });
    // the wrong kind of answer is refused too; the run still waits for the brief
    await expect(resumeRun(t.rt, runId, { kind: 'question', answer: 'x' }, t.sink)).rejects.toMatchObject({ status: 409, body: { error: 'not_waiting_for_that' } });
    // an edit that keeps the numbers is applied
    const ok = { ...approve, brief: { ...approve.brief, audience: 'Team leads' }, facts: [{ id: 'f1', approved: true, claim: '62% of staff reuse one password' }] };
    expect((await resumeRun(t.rt, runId, ok, t.sink)).status).toBe('interrupted');
    const saved = JSON.parse((await t.rt.store.readProjectFile(t.projectId, 'source/facts.json'))!.toString('utf8'));
    expect(saved.facts[0].claim).toBe('62% of staff reuse one password');
    expect(JSON.parse((await t.rt.store.readProjectFile(t.projectId, 'source/brief.json'))!.toString('utf8')).audience).toBe('Team leads');
  } finally { await t.cleanup(); }
});

test('a link that cannot be read ends the run with needs_text and no brief', async () => {
  const t = await env([]);
  try {
    const out = await startRun(t.rt, { projectId: t.projectId, input: { kind: 'link', url: 'http://127.0.0.1:9/x', format: 'single' }, mode: 'interactive', sink: t.sink });
    expect(out.status).toBe('needs_text');
    expect(await t.rt.store.readProjectFile(t.projectId, 'source/brief.json')).toBeNull();
    expect(t.fake.calls).toHaveLength(0);
    expect(t.events.at(-1)).toEqual({ type: 'run_status', runId: out.runId, status: 'needs_text' });
  } finally { await t.cleanup(); }
});

test('carousel: covers first, then the picked concept becomes a full carousel that finalize saves', async () => {
  const pageRoute = (m: BaseMessage[]) => {
    const n = Number(userText(m).match(/Design page (\d+) of (\d+)/)?.[1] ?? 0);
    if (!n) return undefined;
    return designLlm({ pages: [{ role: n === 4 ? 'closing' : 'content', html: `<div data-name="Page"><h2 data-name="Title">Page ${n}</h2></div>`, blockJson: null, background: [], layoutPlan: 'plan', footerNote: null }], usedFactIds: ['f1'] });
  };
  const e = await testEnv({
    responses: [briefLlm({ format: 'carousel', pages: 4 }), factsLlm, conceptsLlm('carousel', 4)], measurer: fakeMeasurer(),
    route: (m) => (isRevise(m) ? keepPage : isReview(m) ? passReview : isClaims(m) ? noClaims : isDesign(m) ? designLlm() : pageRoute(m)),
  });
  const sink = { emit: (ev: RunEvent) => { e.events.push(ev); } };
  try {
    const { runId } = await startRun(e.rt, { projectId: e.projectId, input: { ...input, format: 'carousel' }, mode: 'interactive', sink });
    await resumeRun(e.rt, runId, approve, sink);
    expect(e.fake.calls.filter((c) => /Design page/.test(userText(c)))).toHaveLength(0);
    expect((await resumeRun(e.rt, runId, { kind: 'pick_concept', action: 'pick', conceptId: 'c1' }, sink)).status).toBe('done');
    const saved = await e.rt.store.loadDesign(e.projectId);
    expect(saved.format.kind).toBe('carousel');
    expect(saved.pages).toHaveLength(4);
    expect(e.fake.calls.filter((c) => /Design page/.test(userText(c)))).toHaveLength(3);
    expect(e.events.filter((ev) => ev.type === 'step_done' && ev.node === 'design_page')).toHaveLength(3);
  } finally { await e.cleanup(); }
});

test('carousel: a page left out is told to the user when the design is saved (review)', async () => {
  const pageRoute = (m: BaseMessage[]) => {
    const n = Number(userText(m).match(/Design page (\d+) of (\d+)/)?.[1] ?? 0);
    if (!n) return undefined;
    if (n === 3) return new Error('model exploded');
    return designLlm({ pages: [{ role: n === 4 ? 'closing' : 'content', html: `<div data-name="Page"><h2 data-name="Title">Page ${n}</h2></div>`, blockJson: null, background: [], layoutPlan: 'plan', footerNote: null }], usedFactIds: ['f1'] });
  };
  const e = await testEnv({
    responses: [briefLlm({ format: 'carousel', pages: 4 }), factsLlm, conceptsLlm('carousel', 4)], measurer: fakeMeasurer(),
    route: (m) => (isRevise(m) ? keepPage : isReview(m) ? passReview : isClaims(m) ? noClaims : isDesign(m) ? designLlm() : pageRoute(m)),
  });
  const sink = { emit: (ev: RunEvent) => { e.events.push(ev); } };
  try {
    const { runId } = await startRun(e.rt, { projectId: e.projectId, input: { ...input, format: 'carousel' }, mode: 'interactive', sink });
    await resumeRun(e.rt, runId, approve, sink);
    expect((await resumeRun(e.rt, runId, { kind: 'pick_concept', action: 'pick', conceptId: 'c1' }, sink)).status).toBe('done');
    expect((await e.rt.store.loadDesign(e.projectId)).pages).toHaveLength(3);
    const said = e.events.filter((ev): ev is Extract<RunEvent, { type: 'message_delta' }> => ev.type === 'message_delta').map((ev) => ev.text).join('');
    expect(said).toMatch(/Saved the design \(version \d+\)/);
    expect(said).toMatch(/left out page 3 of 4/);
  } finally { await e.cleanup(); }
});

test('recoverRuns at server start: a run left running at an interrupt becomes interrupted; one stopped mid-step becomes failed (review)', async () => {
  const t = await env([briefLlm(), factsLlm]);
  try {
    const { runId } = await startRun(t.rt, { projectId: t.projectId, input, mode: 'interactive', sink: t.sink });
    const path = `runs/${runId}/run.json`;
    const rec = JSON.parse((await t.rt.store.readProjectFile(t.projectId, path))!.toString('utf8'));
    // the server stopped after the checkpoint but before the record was written
    await t.rt.store.writeProjectFile(t.projectId, path, JSON.stringify({ ...rec, status: 'running', interrupt: undefined }));
    const other = await t.rt.store.createProject({ name: 'Other', design: (await t.rt.store.loadDesign(t.projectId)) });
    await t.rt.store.writeProjectFile(other.id, 'runs/latest-generation.json', JSON.stringify({ runId: 'r-gone' }));
    await t.rt.store.writeProjectFile(other.id, 'runs/r-gone/run.json', JSON.stringify({ ...rec, runId: 'r-gone', projectId: other.id, status: 'running' }));

    const graph = buildGenerationGraph(t.rt);
    expect(await recoverRuns(t.rt, { graph })).toEqual({ interrupted: 1, failed: 1, stopped: 0 });
    expect(await readRunRecord(t.rt.store, t.projectId, runId)).toMatchObject({ status: 'interrupted', interrupt: { kind: 'approve_brief' } });
    expect((await readRunRecord(t.rt.store, other.id, 'r-gone'))!.status).toBe('failed');
    expect(await activeRun(t.rt.store, other.id)).toBeNull();
    // metrics.json follows the recovered status, also for a run with no checkpoint left.
    const metrics = async (pid: string, id: string) => JSON.parse((await t.rt.store.readProjectFile(pid, `runs/${id}/metrics.json`))!.toString('utf8'));
    expect(await metrics(t.projectId, runId)).toMatchObject({ status: 'interrupted' });
    expect(await metrics(other.id, 'r-gone')).toMatchObject({ status: 'failed', branches: [] });
  } finally { await t.cleanup(); }
});

test('every stop of a run writes runs/<id>/metrics.json from the logged events, the trace and the rounds (PLAN P0.3)', async () => {
  const t = await env([briefLlm(), factsLlm, conceptsLlm()]);
  try {
    const { runId } = await startRun(t.rt, { projectId: t.projectId, input, mode: 'interactive', sink: t.sink });
    const metrics = async () => JSON.parse((await t.rt.store.readProjectFile(t.projectId, `runs/${runId}/metrics.json`))!.toString('utf8'));
    expect(await metrics()).toMatchObject({ runId, status: 'interrupted', mode: 'interactive', timings: { continueAtMs: null, conceptsShown: 0 } });
    await resumeRun(t.rt, runId, approve, t.sink);
    expect(await metrics()).toMatchObject({ status: 'interrupted', timings: { conceptsShown: 3, pickWaitMs: null }, waits: [{ kind: 'approve_brief' }] });
    await resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'pick', conceptId: 'c2' }, t.sink);
    const m = await metrics();
    expect(m).toMatchObject({ status: 'done', format: 'single', platform: 'linkedin', timings: { conceptsShown: 3, firstConceptMs: expect.any(Number), afterPickMs: expect.any(Number) } });
    expect(m.waits.map((w: { kind: string }) => w.kind)).toEqual(['approve_brief', 'pick_concept']);
    expect(m.branches.map((b: { conceptId: string; status: string; attempts: number }) => [b.conceptId, b.status, b.attempts])).toEqual([['c1', 'ready', 1], ['c2', 'ready', 1], ['c3', 'ready', 1]]);
    expect(m.branches[0].reviews).toEqual([{ round: 0, passed: true, scores: passReview.scores, average: 4 }]);
    expect(m.models.byNode.find((n: { node: string }) => n.node === 'design')).toMatchObject({ calls: 3, timeouts: 0 });
    expect(m.nodes.map((n: { node: string }) => n.node)).toEqual(expect.arrayContaining(['brief', 'facts', 'concepts', 'design', 'check', 'visual_review', 'finalize', 'claim_check']));
    expect(m.costUsd).toBeGreaterThan(0);
    // The timed log is kept beside the trace (events.jsonl stays the Debug panel's); the events the client got are unchanged.
    expect((await t.rt.store.readProjectFile(t.projectId, `runs/${runId}/timeline.jsonl`))!.toString('utf8')).toContain('"concept_ready"');
    expect(t.events.at(-1)).toEqual({ type: 'run_status', runId, status: 'done' });
  } finally { await t.cleanup(); }
});

/** The run's cost in metrics.json, its last cost_update and what its trace says was paid. */
async function costsOf(t: TestEnv, runId: string) {
  const round = (v: number) => Math.round(v * 1e6) / 1e6;
  const m = JSON.parse((await t.rt.store.readProjectFile(t.projectId, `runs/${runId}/metrics.json`))!.toString('utf8')) as { costUsd: number };
  const state = (await buildGenerationGraph(t.rt).getState({ configurable: { thread_id: runId } })).values.costs as { usd: number }[];
  const update = t.events.flatMap((e) => (e.type === 'cost_update' ? [e.totalUsd] : [])).at(-1);
  return { metrics: m.costUsd, state: round(state.reduce((a, c) => a + c.usd, 0)), update, trace: round((await readTrace(t.rt.store, t.projectId, runId)).reduce((a, x) => a + x.usd, 0)) };
}

test('the total of a run is the sum of its trace, with repairs, "three more" that failed and a claim check that failed', async () => {
  // The brief needs a repair; "three more" answers with nonsense twice.
  const t = await env([{ nonsense: 1 }, briefLlm(), factsLlm, conceptsLlm(), { nonsense: 1 }, { nonsense: 2 }]);
  try {
    const { runId } = await startRun(t.rt, { projectId: t.projectId, input, mode: 'interactive', sink: t.sink });
    await resumeRun(t.rt, runId, approve, t.sink);
    expect((await resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'more' }, t.sink)).status).toBe('interrupted');
    noClaims.texts[0]!.verdict = 'nonsense';
    expect((await resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'pick', conceptId: 'c2' }, t.sink)).status).toBe('done');
    const c = await costsOf(t, runId);
    expect(c.trace).toBeGreaterThan(0);
    expect(c).toEqual({ metrics: c.trace, state: c.trace, update: c.trace, trace: c.trace });
  } finally { noClaims.texts[0]!.verdict = 'framing'; await t.cleanup(); }
});

test('a run that failed reports what its last step paid, which the saved state cannot know', async () => {
  const t = await env([briefLlm(), { nonsense: 1 }, { nonsense: 2 }]);
  try {
    const out = await startRun(t.rt, { projectId: t.projectId, input, mode: 'interactive', sink: t.sink });
    expect(out.status).toBe('failed');
    const c = await costsOf(t, out.runId);
    expect(c.metrics).toBe(c.trace);
    expect(c.state).toBeLessThan(c.trace);
  } finally { await t.cleanup(); }
});
