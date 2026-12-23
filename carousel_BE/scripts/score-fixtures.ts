import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BatchReport, ConceptEntry, ScenarioEntry } from '@vb/agent';
import type { RunMetrics } from '@vb/schema';

/** A 1×1 PNG: score-sheet tests only copy renders. */
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

export function metricsFor(runId: string, firstMs: number, allMs: number, costUsd: number, timeouts = 0): RunMetrics {
  return {
    version: 1, runId, projectId: `p-${runId}`, mode: 'batch', status: 'done', format: 'single', platform: 'linkedin', startedAt: '', updatedAt: '',
    wallMs: allMs, activeMs: allMs, waits: [],
    timings: { continueAtMs: 0, firstConceptMs: firstMs, allConceptsMs: allMs, firstConceptFromStartMs: firstMs, allConceptsFromStartMs: allMs, conceptsShown: 3, pickWaitMs: null, afterPickMs: 1000, polishMs: null },
    nodes: [], branches: [],
    models: { calls: 1, attempts: 1 + timeouts, retries: timeouts, timeouts, repairs: 0, cachedCalls: 0, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, usd: costUsd, ms: 0, byNode: [] },
    images: { made: 0, failed: 0, usd: 0 }, costUsd, errors: 0,
  };
}

/**
 * Writes <dir>/report.json and a render per page: `scenarios` maps an id to its runs' timings; each run has three
 * concepts (the carousel one, R10, five pages).
 */
export async function writeFakeReport(dir: string, label: string, scenarios: Record<string, { first: number; all: number; usd: number; timeouts?: number }>): Promise<BatchReport> {
  const entries: ScenarioEntry[] = [];
  for (const [id, t] of Object.entries(scenarios)) {
    const runId = `${label}-${id}-run`;
    const pages = id === 'R10' ? 5 : 1;
    const concepts: ConceptEntry[] = [];
    for (const c of ['c1', 'c2', 'c3']) {
      const renders = Array.from({ length: pages }, (_, i) => `renders/${id}/1-${c}-p${i + 1}.png`);
      for (const r of renders) { await mkdir(join(dir, 'renders', id), { recursive: true }); await writeFile(join(dir, r), PNG); }
      concepts.push({
        key: `${id}/1/${c}`, scenarioId: id, runIndex: 1, runId, projectId: `p-${runId}`, conceptId: c, status: 'ready', rounds: 0, fellBack: false,
        family: 'split', strategy: 'contrast', idea: `${label} idea ${c}`, headline: `${label} headline ${c}`, pages, errors: 0, review: 4, renders,
      });
    }
    entries.push({
      id, title: `${id} title`, platform: 'linkedin', format: pages > 1 ? 'carousel' : 'single', ...(pages > 1 ? { pages } : {}), input: `Notes: ${pages > 1 ? 'five steps' : 'three lessons'} </script><b>`,
      passed: true, criteria: [], costUsd: t.usd, ms: t.all, runs: [{ projectId: `p-${runId}`, runId, status: 'done', metrics: metricsFor(runId, t.first, t.all, t.usd, t.timeouts) }],
      concepts, claims: null,
    });
  }
  const report: BatchReport = { version: 1, label, createdAt: '2026-12-20T00:00:00.000Z', live: true, models: { strong: 'gpt-6-luna' }, scenarios: entries, skipped: [] };
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'report.json'), JSON.stringify(report, null, 2));
  return report;
}
