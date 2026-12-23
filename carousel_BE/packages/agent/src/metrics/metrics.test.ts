import { expect, test } from 'vitest';
import { RunMetricsSchema } from '@vb/schema';
import { baseState, branchOf, sampleBrief, sampleConcept } from '../../test/graphState.ts';
import type { TraceEntry } from '../trace/trace.ts';
import { computeRunMetrics, type RunLogLine } from './metrics.ts';

const T0 = Date.parse('2026-12-20T10:00:00.000Z');
const at = (s: number, e: RunLogLine['e']): RunLogLine => ({ t: T0 + s * 1000, e });
const started = (s: number, node: string, branch?: string) => at(s, { type: 'step_started', node, ...(branch ? { branch } : {}) });
const done = (s: number, node: string, ms: number, branch?: string) => at(s, { type: 'step_done', node, ms, usd: 0, ...(branch ? { branch } : {}) });
const trace = (node: string, over: Partial<TraceEntry> = {}): TraceEntry => ({
  at: '', node, promptVersion: 'v', model: 'gpt-6-luna', system: '', user: 'u', output: null,
  inputTokens: 1000, cachedInputTokens: 0, outputTokens: 100, usd: 0.001, ms: 2000, attempt: 1, ...over,
});
function interactiveRun() {
  const c = ['c1', 'c2', 'c3'].map((id) => sampleConcept({ id, idea: id }));
  const events: RunLogLine[] = [
    at(0, { type: 'run_status', status: 'running' }),
    started(0, 'ingest'), done(1, 'ingest', 1000),
    started(1, 'content'), done(15, 'content', 14000),
    at(15, { type: 'interrupt', kind: 'approve_copy' }), at(15, { type: 'run_status', status: 'interrupted' }),
    // The user reads the storyline for 100 s, then approves it.
    at(115, { type: 'run_status', status: 'running' }),
    started(115, 'directions'), done(130, 'directions', 15000),
    started(130, 'design', 'c1'), started(130, 'design', 'c2'), started(130, 'design', 'c3'),
    done(160, 'design', 30000, 'c1'), done(170, 'design', 40000, 'c2'), done(175, 'design', 45000, 'c3'),
    at(178, { type: 'concept_ready', conceptId: 'c2' }),
    at(190, { type: 'concept_ready', conceptId: 'c1' }),
    // c3 fails: never shown.
    at(191, { type: 'interrupt', kind: 'pick_concept' }), at(191, { type: 'run_status', status: 'interrupted' }),
    at(251, { type: 'run_status', status: 'running' }),
    started(251, 'finalize'), done(252, 'finalize', 1000),
    started(252, 'claim_check'), done(256, 'claim_check', 4000),
    at(256, { type: 'run_status', status: 'done' }),
  ];
  const state = baseState('p1', {
    runId: 'r1', mode: 'interactive', brief: sampleBrief({ platform: 'instagram' }), concepts: c,
    branches: {
      c1: { ...branchOf(c[0]!), status: 'needs_fix' },
      c2: { ...branchOf(c[1]!), status: 'ready' },
      c3: { ...branchOf(c[2]!), status: 'failed' },
    },
    costs: [{ node: 'content_agent', model: 'm', inputTokens: 1, outputTokens: 1, usd: 0.004, ms: 1 }, { node: 'design', model: 'm', inputTokens: 1, outputTokens: 1, usd: 0.006, ms: 1 }],
    errors: [{ node: 'branch', branch: 'c3', message: 'x', retryable: false }],
  });
  const traces: TraceEntry[] = [
    trace('content_agent'), trace('content_agent'), trace('claim_check'),
    trace('design', { branch: 'c1', ms: 60000, error: 'Request timed out.', inputTokens: 0, outputTokens: 0, usd: 0 }),
    trace('design', { branch: 'c1', attempt: 2, ms: 28000, cachedInputTokens: 800 }),
    trace('design', { branch: 'c2', cachedInputTokens: 800 }),
    trace('design', { branch: 'c2', user: 'x\n\nYour previous output was invalid: pages.0.html: Required\nReturn output that matches the schema exactly.' }),
    trace('conversion', { model: 'code', usd: 0, inputTokens: 0, outputTokens: 0, ms: 0 }),
  ];
  return { events, state, traces };
}

test('metrics of an interactive run: waits left out, times from Continue, branches and model calls', () => {
  const { events, state, traces } = interactiveRun();
  const m = computeRunMetrics({
    record: { runId: 'r1', projectId: 'p1', mode: 'interactive', status: 'done', startedAt: new Date(T0).toISOString(), updatedAt: new Date(T0 + 256000).toISOString() },
    events, trace: traces, state,
  });
  expect(RunMetricsSchema.parse(m)).toEqual(m);
  expect(m.platform).toBe('instagram');
  expect(m.wallMs).toBe(256000);
  expect(m.waits).toEqual([{ kind: 'approve_copy', ms: 100000 }, { kind: 'pick_concept', ms: 60000 }]);
  expect(m.activeMs).toBe(96000);
  expect(m.timings).toEqual({
    continueAtMs: 15000, firstConceptMs: 63000, allConceptsMs: 75000, firstConceptFromStartMs: 78000, allConceptsFromStartMs: 90000,
    conceptsShown: 2, pickWaitMs: 60000, afterPickMs: 5000, polishMs: null,
  });
  expect(m.nodes.find((n) => n.node === 'design' && n.branch === 'c3')).toEqual({ node: 'design', branch: 'c3', count: 1, ms: 45000, maxMs: 45000 });
  expect(m.nodes.find((n) => n.node === 'content')).toEqual({ node: 'content', count: 1, ms: 14000, maxMs: 14000 });
  const [b1, b2, b3] = m.branches;
  expect(b1).toEqual({
    conceptId: 'c1', status: 'needs_fix', readyMs: 75000, draftMs: 60000,
  });
  expect(b2).toMatchObject({ conceptId: 'c2', status: 'ready', readyMs: 63000, draftMs: 48000 });
  expect(b3).toMatchObject({ conceptId: 'c3', status: 'failed', readyMs: null, draftMs: null });
  expect(m.models).toMatchObject({ calls: 5, attempts: 7, retries: 1, timeouts: 1, repairs: 1, cachedInputTokens: 1600 });
  const design = m.models.byNode.find((n) => n.node === 'design')!;
  expect(design).toMatchObject({ calls: 2, attempts: 4, retries: 1, timeouts: 1, repairs: 1, maxMs: 60000 });
  // vb4 P1.4: answered attempts that read part of their prompt from the provider's cache
  expect(design.cachedCalls).toBe(2);
  expect(m.models.byNode.find((n) => n.node === 'content_agent')!.cachedCalls).toBe(0);
  expect(m.models.cachedCalls).toBe(2);
  expect(m.models.byNode.map((n) => n.node)).not.toContain('code');
  expect(m.costUsd).toBe(0.01);
  expect(m.errors).toBe(1);
});

test('metrics of a batch run: no waits, Continue is the step of the directions, after-pick from the first finalize', () => {
  const state = baseState('p1', { runId: 'r2', mode: 'batch', concepts: [sampleConcept()], branches: { c1: { ...branchOf(sampleConcept()), status: 'ready' } } });
  const events: RunLogLine[] = [
    at(0, { type: 'run_status', status: 'running' }),
    started(0, 'content'), done(5, 'content', 5000),
    started(10, 'directions'), done(10, 'directions', 0),
    started(10, 'design', 'c1'), done(40, 'design', 30000, 'c1'),
    at(50, { type: 'concept_ready', conceptId: 'c1' }),
    started(50, 'finalize'), done(51, 'finalize', 1000),
    started(51, 'polish'), done(80, 'polish', 29000),
    at(80, { type: 'run_status', status: 'done' }),
  ];
  const m = computeRunMetrics({ record: { runId: 'r2', projectId: 'p1', mode: 'batch', status: 'done', startedAt: new Date(T0).toISOString(), updatedAt: '' }, events, trace: [], state });
  expect(m.waits).toEqual([]);
  expect(m.timings).toEqual({
    continueAtMs: 10000, firstConceptMs: 40000, allConceptsMs: 40000, firstConceptFromStartMs: 50000, allConceptsFromStartMs: 50000,
    conceptsShown: 1, pickWaitMs: null, afterPickMs: 30000, polishMs: 29000,
  });
  expect(m.platform).toBe('linkedin');
});

test('metrics of a run still waiting at the picker, and of a run with no events', () => {
  const { events, state, traces } = interactiveRun();
  const cut = events.slice(0, events.findIndex((e) => e.e.type === 'interrupt' && e.e.kind === 'pick_concept') + 2);
  const m = computeRunMetrics({ record: { runId: 'r1', projectId: 'p1', mode: 'interactive', status: 'interrupted', startedAt: new Date(T0).toISOString(), updatedAt: '' }, events: cut, trace: traces, state });
  expect(m.status).toBe('interrupted');
  expect(m.timings).toMatchObject({ conceptsShown: 2, pickWaitMs: null, afterPickMs: null });
  const empty = computeRunMetrics({ record: { runId: 'r3', projectId: 'p1', mode: 'batch', status: 'failed', startedAt: new Date(T0).toISOString(), updatedAt: '' }, events: [], trace: [], state: null });
  expect(RunMetricsSchema.parse(empty)).toMatchObject({ wallMs: 0, branches: [], timings: { continueAtMs: null, firstConceptMs: null, conceptsShown: 0 } });
});

test('a trace entry marked as a timeout counts as one whatever its error text says (vb4 P1.3)', () => {
  const m = computeRunMetrics({
    record: { runId: 'r4', projectId: 'p1', mode: 'batch', status: 'done', startedAt: new Date(T0).toISOString(), updatedAt: new Date(T0 + 1000).toISOString() },
    events: [], state: null,
    trace: [trace('design', { error: 'Request was aborted.', timeout: true, usd: 0 }), trace('design', { attempt: 2 }), trace('fix', { error: 'bad request', usd: 0 })],
  });
  expect(m.models).toMatchObject({ timeouts: 1 });
  expect(m.models.byNode.find((n) => n.node === 'fix')).toMatchObject({ timeouts: 0 });
});
