import { expect, test } from 'vitest';
import { COMPOSITION_FAMILIES, COMPOSITION_FAMILY_NOTES } from './constants.ts';
import { RunMetricsSchema, type RunMetrics } from './metrics.ts';

test('composition families: the eleven from PLAN P0.4, each with a one-line note', () => {
  expect(COMPOSITION_FAMILIES).toEqual([
    'type-poster', 'hero-number', 'split', 'timeline-path', 'grid', 'stacked-rows', 'diagram', 'image-led', 'annotated-object', 'editorial', 'other',
  ]);
  for (const f of COMPOSITION_FAMILIES) {
    expect(COMPOSITION_FAMILY_NOTES[f].length, f).toBeGreaterThan(10);
    expect(COMPOSITION_FAMILY_NOTES[f]).not.toContain('\n');
  }
});

export const sampleMetrics = (): RunMetrics => ({
  version: 1, runId: 'r1', projectId: 'p1', mode: 'batch', status: 'done', format: 'single', platform: 'linkedin',
  startedAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:02:00.000Z',
  wallMs: 120000, activeMs: 120000, waits: [],
  timings: { continueAtMs: 20000, firstConceptMs: 40000, allConceptsMs: 70000, firstConceptFromStartMs: 60000, allConceptsFromStartMs: 90000, conceptsShown: 3, pickWaitMs: null, afterPickMs: 15000, polishMs: null },
  nodes: [{ node: 'design', branch: 'c1', count: 1, ms: 30000, maxMs: 30000 }],
  branches: [{ conceptId: 'c1', status: 'ready', rounds: 0, attempts: 1, fellBack: false, readyMs: 40000, draftMs: 38000, checkErrors: [{ round: 0, errors: 0, warnings: 1, byCheck: {} }], reviews: [{ round: 0, passed: true, scores: { hierarchy: 4 }, average: 4 }] }],
  models: {
    calls: 6, attempts: 7, retries: 1, timeouts: 1, repairs: 0, cachedCalls: 0, inputTokens: 1000, cachedInputTokens: 200, outputTokens: 100, usd: 0.01, ms: 90000,
    byNode: [{ node: 'design', calls: 1, attempts: 2, retries: 1, timeouts: 1, repairs: 0, cachedCalls: 0, inputTokens: 500, cachedInputTokens: 0, outputTokens: 50, usd: 0.005, ms: 60000, maxMs: 60000 }],
  },
  images: { made: 0, failed: 0, usd: 0 }, costUsd: 0.01, errors: 0,
});

test('RunMetrics parses a full record and rejects unknown keys', () => {
  expect(RunMetricsSchema.parse(sampleMetrics())).toBeTruthy();
  expect(RunMetricsSchema.safeParse({ ...sampleMetrics(), extra: 1 }).success).toBe(false);
  expect(RunMetricsSchema.safeParse({ ...sampleMetrics(), version: 2 }).success).toBe(false);
});

test('a metrics file written before cachedCalls existed still parses, with 0 (vb4 P1.4)', () => {
  const old = sampleMetrics() as unknown as { models: Record<string, unknown> & { byNode: Record<string, unknown>[] } };
  delete old.models.cachedCalls;
  delete old.models.byNode[0]!.cachedCalls;
  const m = RunMetricsSchema.parse(old);
  expect([m.models.cachedCalls, m.models.byNode[0]!.cachedCalls]).toEqual([0, 0]);
});
