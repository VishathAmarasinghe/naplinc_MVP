import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Scenario } from '@vb/schema';
import type { CriterionResult, ScenarioRun } from './runScenario.ts';

/** A batch of scenario runs: workspace/reports/<date>-<label>/ with report.json, report.md and one storyline per scenario. */

export type ScenarioEntry = {
  id: string; title: string; platform: string; input: string; passed: boolean; criteria: CriterionResult[]; costUsd: number; ms: number;
  projectId?: string; runId?: string; status?: string; searched?: number;
  /** The storyline's file, relative to the report folder. */
  storyline?: string;
  /** The scenario threw before it could be judged. */
  error?: string;
};
export type BatchReport = {
  version: 2; label: string; createdAt: string; live: boolean;
  /** File name of the models config it ran on, and the model per tier in it. */
  modelsFile: string; models: Record<string, string>;
  scenarios: ScenarioEntry[];
  /** Scenarios the --max-usd limit kept from running. */
  skipped: string[];
};

const head = (sc: Scenario) => ({ id: sc.id, title: sc.title, platform: sc.input.platform ?? 'linkedin', input: sc.input.text ?? sc.input.url ?? '' });

/** The report entry of one scenario run, with its storyline written under `dir`. */
export async function scenarioEntry(sc: Scenario, run: ScenarioRun, dir: string): Promise<ScenarioEntry> {
  const file = `${sc.id}.md`;
  if (run.storyline) await writeFile(join(dir, file), `${run.storyline}\n## To the designer\n\n${run.message ?? '(nothing)'}\n`);
  return {
    ...head(sc), passed: run.criteria.every((c) => c.pass), criteria: run.criteria, costUsd: run.costUsd, ms: run.ms,
    projectId: run.projectId, runId: run.runId, status: run.status, searched: run.searched, ...(run.storyline ? { storyline: file } : {}),
  };
}

/** The entry of a scenario that threw. */
export const failedEntry = (sc: Scenario, error: string, ms: number): ScenarioEntry => ({ ...head(sc), passed: false, criteria: [], costUsd: 0, ms, error });

/** report.md: one table of scenarios, then each failed criterion. */
export function formatBatchReport(r: BatchReport): string {
  const passed = r.scenarios.filter((s) => s.passed).length;
  const failed = r.scenarios.flatMap((s) => [...(s.error ? [`- **${s.id}** error: ${s.error}`] : []), ...s.criteria.filter((c) => !c.pass).map((c) => `- **${s.id}** ${c.kind}: ${c.detail}`)]);
  return [
    `# Scenario batch: ${r.label}`, '',
    `${r.createdAt} · ${r.live ? 'live' : 'fake model'} · models (${r.modelsFile}): ${Object.entries(r.models).map(([t, m]) => `${t} ${m}`).join(', ')}`, '',
    `${passed} of ${r.scenarios.length} scenarios passed every criterion. Together $${r.scenarios.reduce((a, s) => a + s.costUsd, 0).toFixed(4)}.${r.skipped.length ? ` Not run (cost limit): ${r.skipped.join(', ')}.` : ''}`, '',
    '| Scenario | Platform | Criteria | Web questions | Cost | Time | Storyline |', '|---|---|---|---|---|---|---|',
    ...r.scenarios.map((s) => `| ${s.id} ${s.title} | ${s.platform} | ${s.passed ? 'pass' : 'FAIL'} | ${s.searched ?? '–'} | $${s.costUsd.toFixed(4)} | ${(s.ms / 1000).toFixed(1)} s | ${s.storyline ? `[read](${s.storyline})` : '–'} |`), '',
    ...(failed.length ? ['## Failed criteria', '', ...failed, ''] : []),
  ].join('\n');
}
