import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { renderPage } from '@vb/renderer';
import type { CriterionResult, ScenarioRun } from './runScenario.ts';
import type { RunMetrics, Scenario } from '@vb/schema';
import { serverRenderCtx } from '../renderCtx.ts';
import type { Runtime } from '../runtime.ts';

/**
 * A scenario batch report (vb4 PLAN P0.1): workspace/reports/<date>-<label>/report.json, report.md and renders/. The
 * blind score sheet (scripts/score-sheet.ts) and the score report (scripts/score-report.ts) read it.
 */

export type ConceptEntry = {
  /** Unique in the report: `<scenario>/<run>/<concept>`. */
  key: string;
  scenarioId: string; runIndex: number; runId: string; projectId: string; conceptId: string;
  status: string; rounds: number; fellBack: boolean;
  /** The concept's composition family (vb4 P2.1); a v3 concept's archetype. */
  family: string; strategy: string; idea: string; headline: string;
  pages: number;
  /** Measured errors in the concept's last check report. */
  errors: number;
  /** Average of the last review's scores, when it had one. */
  review: number | null;
  /** PNG of every page, relative to the report folder. */
  renders: string[];
};
export type ClaimCounts = { texts: number; supported: number; framing: number; unsupported: number; overstated: number };
export type ScenarioEntry = {
  id: string; title: string; platform: string; format: 'single' | 'carousel'; pages?: number; input: string;
  passed: boolean; criteria: CriterionResult[]; costUsd: number; ms: number;
  /** The scenario threw before it could be judged. */
  error?: string;
  runs: { projectId: string; runId: string; status: string; metrics: RunMetrics | null }[];
  concepts: ConceptEntry[];
  claims: ClaimCounts | null;
};
/** The system that makes the posts: today's chain of steps, or the two agents (docs/two-agent-plan.md). */
export const ENGINES = ['classic', 'team'] as const;
export type Engine = (typeof ENGINES)[number];

export type BatchReport = {
  version: 1; label: string; createdAt: string; live: boolean;
  /** Reports from before the switch have neither field: classic, on models.json. */
  engine?: Engine;
  /** File name of the models config it ran on. */
  modelsFile?: string;
  /** Model per tier, from that file, so a label says what it ran on. */
  models: Record<string, string>;
  scenarios: ScenarioEntry[];
  /** Scenarios the --max-usd limit kept from running. */
  skipped: string[];
};

/** Nearest-rank percentile (p in 0–100) of the numbers given; null for none. */
export function percentile(values: number[], p: number): number | null {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  return v[Math.min(v.length - 1, Math.max(0, Math.ceil((p / 100) * v.length) - 1))]!;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);

/** One concept's summary and a PNG of each of its pages under <dir>/renders/<scenario>/. */
async function conceptEntries(rt: Runtime, run: ScenarioRun, dir: string): Promise<ConceptEntry[]> {
  const out: ConceptEntry[] = [];
  const many = run.runs.length > 1;
  for (const [key, design] of Object.entries(run.result.designs)) {
    const [, runPart, conceptPart] = many ? /^r(\d+):(.+)$/.exec(key) ?? [] : [key, '1', key];
    const runIndex = Number(runPart ?? 1);
    const conceptId = conceptPart ?? key;
    const r = run.runs[runIndex - 1]!;
    const b = run.result.state.branches[key];
    const concept = run.result.state.concepts.find((c) => c.id === key);
    const renders: string[] = [];
    try {
      const ctx = await serverRenderCtx(rt, r.projectId, 'export');
      for (const [i, page] of design.pages.entries()) {
        const rel = `renders/${run.id}/${runIndex}-${conceptId}-p${i + 1}.png`;
        const png = await rt.measurer.screenshot(renderPage(design, page.id, ctx));
        await mkdir(dirname(join(dir, rel)), { recursive: true });
        await writeFile(join(dir, rel), png);
        renders.push(rel);
      }
    } catch (err) {
      console.error(`[report] could not render ${run.id} ${key}:`, err instanceof Error ? err.message : err);
    }
    const last = run.result.reports[key];
    const scores = b?.review?.scores ? Object.values(b.review.scores) : [];
    out.push({
      key: `${run.id}/${runIndex}/${conceptId}`, scenarioId: run.id, runIndex, runId: r.runId, projectId: r.projectId, conceptId,
      status: b?.status ?? 'missing', rounds: b?.rounds ?? 0, fellBack: !!b?.fellBack,
      family: concept?.direction?.family ?? concept?.archetype ?? '', strategy: concept?.strategy ?? '', idea: concept?.idea ?? '', headline: concept?.headline ?? '',
      pages: design.pages.length, errors: last ? last.items.filter((i) => i.severity === 'error').length : 0,
      review: scores.length ? Math.round(avg(scores)! * 100) / 100 : null, renders,
    });
  }
  return out;
}

function claimCounts(run: ScenarioRun): ClaimCounts | null {
  const texts = (run.result.claims ?? []).flatMap((c) => c.texts);
  if (!run.result.claims?.length) return null;
  const n = (v: string) => texts.filter((t) => t.verdict === v && !t.accepted).length;
  return { texts: texts.length, supported: n('supported'), framing: n('framing'), unsupported: n('unsupported'), overstated: n('overstated') };
}

/** The report entry of one scenario run, with its renders written under <dir>. */
export async function scenarioEntry(rt: Runtime, sc: Scenario, run: ScenarioRun, dir: string): Promise<ScenarioEntry> {
  return {
    ...scenarioHead(sc), passed: run.criteria.every((c) => c.pass), criteria: run.criteria, costUsd: run.costUsd, ms: run.ms,
    runs: run.runs, concepts: await conceptEntries(rt, run, dir), claims: claimCounts(run),
  };
}

/** The entry of a scenario that threw. */
export function failedEntry(sc: Scenario, error: string, ms: number): ScenarioEntry {
  return { ...scenarioHead(sc), passed: false, criteria: [], costUsd: 0, ms, error, runs: [], concepts: [], claims: null };
}

function scenarioHead(sc: Scenario) {
  return {
    id: sc.id, title: sc.title, platform: sc.input.platform ?? 'linkedin', format: sc.input.format,
    ...(sc.input.pages ? { pages: sc.input.pages } : {}), input: sc.input.text ?? sc.input.url ?? '',
  };
}

const secs = (ms: number | null) => (ms === null ? '–' : `${(ms / 1000).toFixed(1)} s`);
const usd = (v: number | null) => (v === null ? '–' : `$${v.toFixed(4)}`);

/** "2 ($0.1100)": pictures made in a scenario's runs and what the image model cost. */
function imagesOf(s: ScenarioEntry): string {
  const all = s.runs.flatMap((r) => (r.metrics?.images ? [r.metrics.images] : []));
  const made = all.reduce((a, i) => a + i.made, 0);
  const failed = all.reduce((a, i) => a + i.failed, 0);
  return made || failed ? `${made} (${usd(all.reduce((a, i) => a + i.usd, 0))})${failed ? `, ${failed} not made` : ''}` : '–';
}

/** The batch's p50/p90 numbers: time, cost, timeouts, first-draft passes. */
export function batchStats(report: Pick<BatchReport, 'scenarios'>) {
  const metrics = report.scenarios.flatMap((s) => s.runs.map((r) => r.metrics)).filter((m): m is RunMetrics => !!m);
  const concepts = report.scenarios.flatMap((s) => s.concepts);
  const pick = (f: (m: RunMetrics) => number | null) => metrics.map(f).filter((x): x is number => x !== null);
  const first = pick((m) => m.timings.firstConceptMs);
  const all = pick((m) => m.timings.allConceptsMs);
  const cost = metrics.map((m) => m.costUsd);
  return {
    runs: metrics.length,
    firstConcept: { p50: percentile(first, 50), p90: percentile(first, 90) },
    allConcepts: { p50: percentile(all, 50), p90: percentile(all, 90) },
    costPerRun: { p50: percentile(cost, 50), p90: percentile(cost, 90), total: cost.reduce((a, x) => a + x, 0) },
    timeouts: metrics.reduce((a, m) => a + m.models.timeouts, 0),
    retries: metrics.reduce((a, m) => a + m.models.retries, 0),
    images: {
      made: metrics.reduce((a, m) => a + (m.images?.made ?? 0), 0), failed: metrics.reduce((a, m) => a + (m.images?.failed ?? 0), 0),
      usd: metrics.reduce((a, m) => a + (m.images?.usd ?? 0), 0),
    },
    concepts: concepts.length,
    readyFirstDraft: concepts.filter((c) => c.status === 'ready').length,
    fellBack: concepts.filter((c) => c.fellBack).length,
    needsFix: concepts.filter((c) => c.status === 'needs_fix').length,
  };
}

/** report.md: one table of scenarios, then the batch's numbers, then each failed criterion. */
export function formatBatchReport(report: BatchReport): string {
  const st = batchStats(report);
  const passed = report.scenarios.filter((s) => s.passed).length;
  const rows = report.scenarios.map((s) => {
    const m = s.runs[0]?.metrics;
    const failed = s.error ? `error: ${s.error}` : s.criteria.filter((c) => !c.pass).map((c) => c.kind).join(', ') || '–';
    return `| ${s.id} | ${s.platform} ${s.format}${s.pages ? ` ${s.pages}p` : ''} | ${s.passed ? 'pass' : 'FAIL'} | ${secs(m?.timings.firstConceptMs ?? null)} | ${secs(m?.timings.allConceptsMs ?? null)} | ${usd(s.costUsd)} | ${imagesOf(s)} | ${s.concepts.map((c) => c.status).join(', ') || '–'} | ${failed} |`;
  });
  const details = report.scenarios.flatMap((s) => [
    ...(s.error ? [`- **${s.id}** error: ${s.error}`] : []),
    ...s.criteria.filter((c) => !c.pass).map((c) => `- **${s.id}** ${c.kind}: ${c.detail}`),
  ]);
  return [
    `# Scenario batch: ${report.label}`,
    '',
    `${report.createdAt} · ${report.live ? 'live' : 'fake model'} · engine: ${report.engine ?? 'classic'} · models${report.modelsFile ? ` (${report.modelsFile})` : ''}: ${Object.entries(report.models).map(([t, m]) => `${t} ${m}`).join(', ')}`,
    '',
    `${passed} of ${report.scenarios.length} scenarios passed every criterion.${report.skipped.length ? ` Not run (cost limit): ${report.skipped.join(', ')}.` : ''}`,
    '',
    '| Scenario | Platform / format | Criteria | First concept | All concepts | Cost | Images | Concepts | Failed |',
    '|---|---|---|---|---|---|---|---|---|',
    ...rows,
    '',
    '## Batch numbers',
    '',
    '| Measure | Value | |',
    '|---|---|---|',
    `| First concept from Continue | p50 ${secs(st.firstConcept.p50)} | p90 ${secs(st.firstConcept.p90)} |`,
    `| All concepts from Continue | p50 ${secs(st.allConcepts.p50)} | p90 ${secs(st.allConcepts.p90)} |`,
    `| Cost per run | p50 ${usd(st.costPerRun.p50)} | p90 ${usd(st.costPerRun.p90)} |`,
    `| Cost of the batch | ${usd(st.costPerRun.total)} | ${st.runs} runs |`,
    `| Model timeouts / retries | ${st.timeouts} | ${st.retries} |`,
    `| Generated images | ${st.images.made} made, ${st.images.failed} not made | ${usd(st.images.usd)} |`,
    `| Concepts ready on the first draft | ${st.readyFirstDraft} of ${st.concepts} | fallbacks ${st.fellBack}, needs_fix ${st.needsFix} |`,
    '',
    ...(details.length ? ['## Failed criteria', '', ...details, ''] : []),
    'Score the renders blind: `npx tsx scripts/score-sheet.ts <this folder>`.',
    '',
  ].join('\n');
}
