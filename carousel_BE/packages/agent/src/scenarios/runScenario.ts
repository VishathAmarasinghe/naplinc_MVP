import { newDesign, type RunEvent, type RunMetrics, type Scenario } from '@vb/schema';
import { startRun } from '../graph/runs.ts';
import { readRunMetrics } from '../metrics/metrics.ts';
import type { RunInput } from '../nodes/ingest.ts';
import type { Runtime } from '../runtime.ts';
import { HANDOVER_FILE, teamGraph } from '../team/graph.ts';
import { NO_LETTER } from '../team/content/turn.ts';
import { storylineDocument } from '../team/messages.ts';
import type { TeamState } from '../team/state.ts';
import { readTrace } from '../trace/trace.ts';
import { evaluateCriterion } from './criteria.ts';

export type CriterionResult = { kind: string; pass: boolean; detail: string };
export type ScenarioRun = {
  id: string; title: string; criteria: CriterionResult[]; costUsd: number; ms: number;
  projectId: string; runId: string; status: string; metrics: RunMetrics | null;
  /** The storyline with its sources, and the content agent's message to the designer, for a person to read. */
  storyline: string | null; message: string | null;
  /** What was searched on the web. */
  searched: number;
};
export type ScenarioOptions = { log?: (line: string) => void };

/** Runs one scenario on a new project, from the input to the approved storyline, and checks its criteria. The storyline is approved as it is. */
export async function runScenario(rt: Runtime, sc: Scenario, opts: ScenarioOptions = {}): Promise<ScenarioRun> {
  const started = Date.now();
  const { id: projectId } = await rt.store.createProject({ name: `Scenario ${sc.id} ${new Date().toISOString().slice(0, 16)}`, design: newDesign(rt.brand, 'carousel') });
  const errors: string[] = [];
  const sink = {
    emit(e: RunEvent) {
      if (e.type === 'step_started') opts.log?.(`  · ${e.label}`);
      if (e.type === 'error') errors.push(e.error.message);
    },
  };
  const input: RunInput = { ...sc.input, ...(sc.extraSources ? { extraSources: sc.extraSources } : {}) };
  const { runId, status } = await startRun(rt, { projectId, input, mode: 'batch', scenarioAnswer: sc.answer ?? null, sink });
  const ms = Date.now() - started;
  const s = (await teamGraph(rt).getState({ configurable: { thread_id: runId } })).values as TeamState;
  const [metrics, trace, handover] = await Promise.all([
    readRunMetrics(rt.store, projectId, runId).catch(() => null), readTrace(rt.store, projectId, runId), rt.store.readProjectFile(projectId, HANDOVER_FILE).catch(() => null),
  ]);
  const paid = trace.reduce((a, t) => a + t.usd, 0);
  const costUsd = metrics?.costUsd ?? paid;
  const story = s.storyline;
  const cited = new Set((story?.slides ?? []).flatMap((x) => [x.title, ...x.texts].flatMap((t) => t.factIds)));
  const web = s.sources?.filter((x) => x.kind === 'web') ?? [];
  const result = { state: { storyline: story, facts: s.facts ?? [], sources: s.sources ?? [], conflicts: s.conflicts ?? [] }, costUsd, ms };
  const criteria: CriterionResult[] = [
    { kind: 'finished', pass: status === 'done', detail: errors.length ? `${status}: ${errors.join('; ')}` : status },
    { kind: 'storylineChecked', pass: !!story && !s.copyOpen.length, detail: story ? s.copyOpen.join(' ') || `version ${story.version}, ${cited.size} facts used` : 'no storyline' },
    { kind: 'handover', pass: !!handover && !handover.includes(NO_LETTER), detail: handover?.includes(NO_LETTER) ? 'code had to write it: the agent ran out of steps' : handover ? `${s.messages.at(-1)?.text.split(/\s+/).length ?? 0} words written by the agent` : 'none' },
    { kind: 'webSourcesLinked', pass: web.every((x) => !!x.url), detail: web.length ? web.map((x) => x.url).join(' ') : 'nothing from the web' },
    { kind: 'costAddsUp', pass: Math.abs(costUsd - paid) < 1e-6, detail: `$${costUsd.toFixed(6)} in the run, $${paid.toFixed(6)} in its trace` },
    ...(sc.checks ?? []).map((c) => ({ kind: c.kind, ...evaluateCriterion(c, result) })),
  ];
  return {
    id: sc.id, title: sc.title, criteria, costUsd, ms, projectId, runId, status, metrics, searched: s.searched ?? 0,
    storyline: story ? storylineDocument(story, s.facts, s.sources) : null, message: s.messages?.at(-1)?.text ?? null,
  };
}

/** The lines run-scenario prints. */
export function formatScenarioRun(r: ScenarioRun): string[] {
  const passed = r.criteria.filter((c) => c.pass).length;
  const quote = (t: string) => t.trimEnd().split('\n').map((l) => `  | ${l}`);
  return [
    `${r.id} ${r.title}`,
    `  run ${r.runId} (project ${r.projectId}): ${r.status}`,
    ...r.criteria.map((c) => `  ${c.pass ? 'PASS' : 'FAIL'} ${c.kind}: ${c.detail}`),
    ...(r.storyline ? ['', ...quote(r.storyline)] : []),
    ...(r.message ? ['', '  To the designer:', ...quote(r.message)] : []),
    '',
    `${passed}/${r.criteria.length} criteria passed · ${r.searched} web question(s) · $${r.costUsd.toFixed(4)} · ${(r.ms / 1000).toFixed(1)} s`,
  ];
}
