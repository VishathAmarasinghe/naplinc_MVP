import { expect, test } from 'vitest';
import { RunMetricsSchema, type CheckReport } from '@vb/schema';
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
const report = (errors: CheckReport['items'][number]['check'][], warnings = 0): CheckReport => ({
  target: {}, passed: !errors.length, claims: [], costUsd: 0,
  items: [
    ...errors.map((check) => ({ check, severity: 'error' as const, pageId: 'p1', nodeId: 'n1', nodeName: 'X', message: 'm' })),
    ...Array.from({ length: warnings }, () => ({ check: 'typeRatio' as const, severity: 'warning' as const, pageId: 'p1', nodeId: 'n1', nodeName: 'X', message: 'w' })),
  ],
});

function interactiveRun() {
  const c = ['c1', 'c2', 'c3'].map((id) => sampleConcept({ id, idea: id }));
  const events: RunLogLine[] = [
    at(0, { type: 'run_status', status: 'running' }),
    started(0, 'ingest'), done(1, 'ingest', 1000),
    started(1, 'brief'), done(9, 'brief', 8000),
    started(9, 'facts'), done(15, 'facts', 6000),
    at(15, { type: 'interrupt', kind: 'approve_brief' }), at(15, { type: 'run_status', status: 'interrupted' }),
    // The user reads the brief for 100 s, then presses Continue.
    at(115, { type: 'run_status', status: 'running' }),
    started(115, 'pick_library'), done(116, 'pick_library', 1000),
    started(116, 'concepts'), done(130, 'concepts', 14000),
    started(130, 'design', 'c1'), started(130, 'design', 'c2'), started(130, 'design', 'c3'),
    done(160, 'design', 30000, 'c1'), done(170, 'design', 40000, 'c2'), done(175, 'design', 45000, 'c3'),
    at(165, { type: 'review_done', branch: 'c1', round: 0, passed: false, scores: { hierarchy: 3, focus: 4 } }),
    at(166, { type: 'fix_started', branch: 'c1', round: 1 }),
    at(176, { type: 'review_done', branch: 'c2', round: 0, passed: true, scores: { hierarchy: 4, focus: 4 } }),
    at(178, { type: 'concept_ready', conceptId: 'c2' }),
    at(185, { type: 'review_done', branch: 'c1', round: 1, passed: true, scores: { hierarchy: 5, focus: 4 } }),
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
      c1: { ...branchOf(c[0]!), status: 'ready_after_fix', rounds: 1, attempt: 1 },
      c2: { ...branchOf(c[1]!), status: 'ready', attempt: 0 },
      c3: { ...branchOf(c[2]!), status: 'failed' },
    },
    costs: [{ node: 'brief', model: 'm', inputTokens: 1, outputTokens: 1, usd: 0.004, ms: 1 }, { node: 'design', model: 'm', inputTokens: 1, outputTokens: 1, usd: 0.006, ms: 1 }],
    errors: [{ node: 'branch', branch: 'c3', message: 'x', retryable: false }],
  });
  const traces: TraceEntry[] = [
    trace('brief'), trace('facts'), trace('concepts', { cachedInputTokens: 0 }),
    trace('design', { branch: 'c1', ms: 60000, error: 'Request timed out.', inputTokens: 0, outputTokens: 0, usd: 0 }),
    trace('design', { branch: 'c1', attempt: 2, ms: 28000, cachedInputTokens: 800 }),
    trace('design', { branch: 'c2', cachedInputTokens: 800 }),
    trace('design', { branch: 'c2', user: 'x\n\nYour previous output was invalid: pages.0.html: Required\nReturn output that matches the schema exactly.' }),
    trace('concepts', { model: 'code', usd: 0, inputTokens: 0, outputTokens: 0, ms: 0 }),
  ];
  const rounds = { c1: [{ round: 0, report: report(['overflow', 'overflow', 'contrast'], 1) }, { round: 1, report: report([]) }], c2: [{ round: 0, report: report([], 2) }] };
  return { events, state, traces, rounds };
}

test('metrics of an interactive run: waits left out, times from Continue, branches, rounds and model calls', () => {
  const { events, state, traces, rounds } = interactiveRun();
  const m = computeRunMetrics({
    record: { runId: 'r1', projectId: 'p1', mode: 'interactive', status: 'done', startedAt: new Date(T0).toISOString(), updatedAt: new Date(T0 + 256000).toISOString() },
    events, trace: traces, state, rounds,
  });
  expect(RunMetricsSchema.parse(m)).toEqual(m);
  expect(m.platform).toBe('instagram');
  expect(m.wallMs).toBe(256000);
  expect(m.waits).toEqual([{ kind: 'approve_brief', ms: 100000 }, { kind: 'pick_concept', ms: 60000 }]);
  expect(m.activeMs).toBe(96000);
  expect(m.timings).toEqual({
    continueAtMs: 15000, firstConceptMs: 63000, allConceptsMs: 75000, firstConceptFromStartMs: 78000, allConceptsFromStartMs: 90000,
    conceptsShown: 2, pickWaitMs: 60000, afterPickMs: 5000, polishMs: null,
  });
  expect(m.nodes.find((n) => n.node === 'design' && n.branch === 'c3')).toEqual({ node: 'design', branch: 'c3', count: 1, ms: 45000, maxMs: 45000 });
  expect(m.nodes.find((n) => n.node === 'brief')).toEqual({ node: 'brief', count: 1, ms: 8000, maxMs: 8000 });
  const [b1, b2, b3] = m.branches;
  expect(b1).toEqual({
    conceptId: 'c1', status: 'ready_after_fix', rounds: 1, attempts: 2, fellBack: false, readyMs: 75000, draftMs: 60000,
    checkErrors: [{ round: 0, errors: 3, warnings: 1, byCheck: { overflow: 2, contrast: 1 } }, { round: 1, errors: 0, warnings: 0, byCheck: {} }],
    reviews: [{ round: 0, passed: false, scores: { hierarchy: 3, focus: 4 }, average: 3.5 }, { round: 1, passed: true, scores: { hierarchy: 5, focus: 4 }, average: 4.5 }],
  });
  expect(b2).toMatchObject({ conceptId: 'c2', status: 'ready', attempts: 1, readyMs: 63000, draftMs: 48000 });
  expect(b3).toMatchObject({ conceptId: 'c3', status: 'failed', attempts: 0, readyMs: null, draftMs: null, checkErrors: [], reviews: [] });
  expect(m.models).toMatchObject({ calls: 5, attempts: 7, retries: 1, timeouts: 1, repairs: 1, cachedInputTokens: 1600 });
  const design = m.models.byNode.find((n) => n.node === 'design')!;
  expect(design).toMatchObject({ calls: 2, attempts: 4, retries: 1, timeouts: 1, repairs: 1, maxMs: 60000 });
  // vb4 P1.4: answered attempts that read part of their prompt from the provider's cache
  expect(design.cachedCalls).toBe(2);
  expect(m.models.byNode.find((n) => n.node === 'brief')!.cachedCalls).toBe(0);
  expect(m.models.cachedCalls).toBe(2);
  expect(m.models.byNode.map((n) => n.node)).not.toContain('code');
  expect(m.costUsd).toBe(0.01);
  expect(m.errors).toBe(1);
});

test('metrics of a batch run: no waits, Continue is the library step, after-pick from the first finalize', () => {
  const state = baseState('p1', { runId: 'r2', mode: 'batch', concepts: [sampleConcept()], branches: { c1: { ...branchOf(sampleConcept()), status: 'ready', attempt: 0 } } });
  const events: RunLogLine[] = [
    at(0, { type: 'run_status', status: 'running' }),
    started(0, 'brief'), done(5, 'brief', 5000),
    started(10, 'pick_library'), done(10, 'pick_library', 0),
    started(10, 'design', 'c1'), done(40, 'design', 30000, 'c1'),
    at(50, { type: 'concept_ready', conceptId: 'c1' }),
    started(50, 'finalize'), done(51, 'finalize', 1000),
    started(51, 'polish'), done(80, 'polish', 29000),
    at(80, { type: 'run_status', status: 'done' }),
  ];
  const m = computeRunMetrics({ record: { runId: 'r2', projectId: 'p1', mode: 'batch', status: 'done', startedAt: new Date(T0).toISOString(), updatedAt: '' }, events, trace: [], state, rounds: {} });
  expect(m.waits).toEqual([]);
  expect(m.timings).toEqual({
    continueAtMs: 10000, firstConceptMs: 40000, allConceptsMs: 40000, firstConceptFromStartMs: 50000, allConceptsFromStartMs: 50000,
    conceptsShown: 1, pickWaitMs: null, afterPickMs: 30000, polishMs: 29000,
  });
  expect(m.platform).toBe('linkedin');
});

test('metrics of a run still waiting at the picker, and of a run with no events', () => {
  const { events, state, traces, rounds } = interactiveRun();
  const cut = events.slice(0, events.findIndex((e) => e.e.type === 'interrupt' && e.e.kind === 'pick_concept') + 2);
  const m = computeRunMetrics({ record: { runId: 'r1', projectId: 'p1', mode: 'interactive', status: 'interrupted', startedAt: new Date(T0).toISOString(), updatedAt: '' }, events: cut, trace: traces, state, rounds });
  expect(m.status).toBe('interrupted');
  expect(m.timings).toMatchObject({ conceptsShown: 2, pickWaitMs: null, afterPickMs: null });
  const empty = computeRunMetrics({ record: { runId: 'r3', projectId: 'p1', mode: 'batch', status: 'failed', startedAt: new Date(T0).toISOString(), updatedAt: '' }, events: [], trace: [], state: null, rounds: {} });
  expect(RunMetricsSchema.parse(empty)).toMatchObject({ wallMs: 0, format: 'single', branches: [], timings: { continueAtMs: null, firstConceptMs: null, conceptsShown: 0 } });
});

test('a trace entry marked as a timeout counts as one whatever its error text says (vb4 P1.3)', () => {
  const m = computeRunMetrics({
    record: { runId: 'r4', projectId: 'p1', mode: 'batch', status: 'done', startedAt: new Date(T0).toISOString(), updatedAt: new Date(T0 + 1000).toISOString() },
    events: [], state: null, rounds: {},
    trace: [trace('design', { error: 'Request was aborted.', timeout: true, usd: 0 }), trace('design', { attempt: 2 }), trace('fix', { error: 'bad request', usd: 0 })],
  });
  expect(m.models).toMatchObject({ timeouts: 1 });
  expect(m.models.byNode.find((n) => n.node === 'fix')).toMatchObject({ timeouts: 0 });
});
