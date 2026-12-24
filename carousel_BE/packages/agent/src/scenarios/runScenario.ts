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
  /** All slides in one picture, a file of the project; null when nothing was drawn. */
  picture: string | null;
  /** What was searched on the web. */
  searched: number;
};
export type ScenarioOptions = { log?: (line: string) => void };

/** What code says about the drawn carousel: every slide there and designed, one style, reviewed as a whole. */
function carouselCriteria(s: TeamState): CriterionResult[] {
  const id = s.chosenConceptId;
  const design = id ? s.branches[id]?.design : undefined;
  const draft = id ? s.drafts[id] : undefined;
  if (!design || !draft) return [{ kind: 'slidesComplete', pass: false, detail: 'no carousel was made' }];
  const wanted = s.storyline!.slides.length;
  const wrong = s.branches[id!]!.reports.at(-1)?.items.filter((i) => i.check === 'consistency') ?? [];
  const blocked = draft.versions.filter((v) => draft.used[v.slideId] === v.n && v.blocked.length);
  const again = Object.values(s.slides).filter((x) => x.tries > 1).length;
  return [
    { kind: 'slidesComplete', pass: design.pages.length === wanted && !draft.plain.length, detail: `${design.pages.length} of ${wanted} slides${draft.plain.length ? `; set plainly: ${draft.plain.join(', ')}` : ''}${again ? `; ${again} drawn on a second try` : ''}` },
    { kind: 'oneStyle', pass: !wrong.length, detail: wrong.map((i) => `${i.pageId}: ${i.message}`).join('; ') || 'every slide follows the style sheet' },
    { kind: 'nothingBlocked', pass: !blocked.length, detail: blocked.map((v) => `${v.slideId}: ${v.blocked.join(' ')}`).join('; ') || 'no slide has an open problem' },
    { kind: 'reviewed', pass: !!draft.polish?.submitted, detail: `the final review ended: ${draft.polish?.stopped ?? 'never began'}` },
  ];
}

/**
 * Runs one scenario on a new project and checks its criteria: from the input to the saved carousel, or to the approved
 * storyline (RuntimeOptions.storylineOnly). The storyline is approved as it is and the first look is picked.
 */
export async function runScenario(rt: Runtime, sc: Scenario, opts: ScenarioOptions = {}): Promise<ScenarioRun> {
  const started = Date.now();
  const { id: projectId } = await rt.store.createProject({ name: `Scenario ${sc.id} ${new Date().toISOString().slice(0, 16)}`, design: newDesign(rt.brand, 'carousel') });
  const errors: string[] = [];
  let storylineMs: number | null = null;
  const sink = {
    emit(e: RunEvent) {
      if (e.type === 'step_started') {
        opts.log?.(`  · ${e.label}`);
        if (e.node === 'directions') storylineMs ??= Date.now() - started;
      }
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
  const result = { state: { storyline: story, facts: s.facts ?? [], sources: s.sources ?? [], conflicts: s.conflicts ?? [] },
    // Everything paid before the designer's first call is the storyline's.
    costUsd: trace.slice(0, trace.findIndex((t) => t.node === 'design_agent') >>> 0).reduce((a, t) => a + t.usd, 0), ms: storylineMs ?? ms,
    total: rt.storylineOnly ? null : { usd: costUsd, ms },
  };
  const criteria: CriterionResult[] = [
    { kind: 'finished', pass: status === 'done', detail: errors.length ? `${status}: ${errors.join('; ')}` : status },
    { kind: 'storylineChecked', pass: !!story && !s.copyOpen.length, detail: story ? s.copyOpen.join(' ') || `version ${story.version}, ${cited.size} facts used` : 'no storyline' },
    { kind: 'handover', pass: !!handover && !handover.includes(NO_LETTER), detail: handover?.includes(NO_LETTER) ? 'code had to write it: the agent ran out of steps' : handover ? `${s.messages.at(-1)?.text.split(/\s+/).length ?? 0} words written by the agent` : 'none' },
    { kind: 'webSourcesLinked', pass: web.every((x) => !!x.url), detail: web.length ? web.map((x) => x.url).join(' ') : 'nothing from the web' },
    ...(rt.storylineOnly ? [] : carouselCriteria(s)),
    { kind: 'costAddsUp', pass: Math.abs(costUsd - paid) < 1e-6, detail: `$${costUsd.toFixed(6)} in the run, $${paid.toFixed(6)} in its trace` },
    ...(sc.checks ?? []).map((c) => ({ kind: c.kind, ...evaluateCriterion(c, result) })),
  ];
  return {
    id: sc.id, title: sc.title, criteria, costUsd, ms, projectId, runId, status, metrics, searched: s.searched ?? 0,
    storyline: story ? storylineDocument(story, s.facts, s.sources) : null, message: s.messages?.at(-1)?.text ?? null,
    picture: s.chosenConceptId && s.branches[s.chosenConceptId]?.design ? `concepts/${s.chosenConceptId}/all-slides.png` : null,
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
