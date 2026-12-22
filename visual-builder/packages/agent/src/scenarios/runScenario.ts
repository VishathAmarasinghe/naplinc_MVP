import { ClaimReportSchema, COST_CAP_USD, newDesign, type CheckReport, type ClaimReport, type Design, type Engine, type RunEvent, type RunMetrics, type Scenario } from '@vb/schema';
import { Draft } from '../edit/draft.ts';
import { RunBudget } from '../models/budget.ts';
import { generationGraph } from '../graph/graph.ts';
import { HANDOVER_FILE, teamGraph } from '../team/graph.ts';
import type { DraftRecord } from '../team/design/state.ts';
import type { TeamState } from '../team/state.ts';
import { readRunRecord, resumeRun, startRun, type ResumeValue } from '../graph/runs.ts';
import { SHOWN_STATUSES, type GraphState } from '../graph/types.ts';
import type { RunInput } from '../nodes/ingest.ts';
import type { Runtime } from '../runtime.ts';
import { restyleTool } from '../tools/restyle.ts';
import { textInventory } from '../tools/textInventory.ts';
import { readTrace } from '../trace/trace.ts';
import { readRunMetrics } from '../metrics/metrics.ts';
import { CLAIMS_FILE } from '../nodes/claimCheck.ts';
import { evaluateCriterion, type ScenarioResult } from './criteria.ts';

export type CriterionResult = { kind: string; pass: boolean; detail: string };
export type ScenarioRun = {
  id: string; title: string; criteria: CriterionResult[]; costUsd: number; ms: number;
  runs: { projectId: string; runId: string; status: string; metrics: RunMetrics | null }[];
  result: ScenarioResult;
  /** Two agents: the hand-over as the designer receives it, with the words in it. */
  handover?: string;
  /** Two agents: how each draft went. */
  drafts?: DraftRecord[];
};
export type ScenarioOptions = {
  /** S23: closes the current runtime and returns a new one on the same workspace (a server restart). */
  restart?: (rt: Runtime) => Promise<Runtime>;
  log?: (line: string) => void;
  /** Default classic. `team`: the two agents; they make one design until phase 3 of their plan is built. */
  engine?: Engine;
};

type OneRun = {
  projectId: string; runId: string; status: string; state: GraphState; events: RunEvent[];
  timings: { firstConceptMs?: number; allConceptsMs?: number }; rt: Runtime;
};

const GENERATE = /^generate:\s*(.+)$/;
const RESTYLE = /^restyle:\s*(.+)$/;
const RESTART = /^restart-at:\s*(\w+)$/;

async function newProject(rt: Runtime, sc: Scenario, suffix = ''): Promise<string> {
  const meta = await rt.store.createProject({ name: `Scenario ${sc.id}${suffix} ${new Date().toISOString().slice(0, 16)}`, design: newDesign(rt.brand, sc.input.format) });
  return meta.id;
}

function inputOf(sc: Scenario, idea?: string): RunInput {
  if (idea) return { kind: 'idea', text: idea, format: sc.input.format };
  return { ...sc.input, ...(sc.extraSources ? { extraSources: sc.extraSources } : {}) } as RunInput;
}

function sinkFor(events: RunEvent[], timings: OneRun['timings'], started: number, log?: (l: string) => void) {
  return {
    emit(e: RunEvent) {
      events.push(e);
      if (e.type === 'concept_ready') {
        const ms = Date.now() - started;
        timings.firstConceptMs ??= ms;
        timings.allConceptsMs = ms;
      }
      if (e.type === 'step_started') log?.(`  · ${e.label}`);
    },
  };
}

async function stateOf(rt: Runtime, runId: string, engine?: Engine): Promise<GraphState> {
  return (await (engine === 'team' ? teamGraph(rt) : generationGraph(rt)).getState({ configurable: { thread_id: runId } })).values as GraphState;
}

/** One batch run: interrupts answer themselves (the scenario's answer, the brief as written, every passing concept). */
async function batchRun(rt: Runtime, sc: Scenario, opts: ScenarioOptions, over: { idea?: string; references?: 'on' | 'off'; suffix?: string } = {}): Promise<OneRun> {
  const projectId = await newProject(rt, sc, over.suffix);
  const events: RunEvent[] = [];
  const timings: OneRun['timings'] = {};
  const started = Date.now();
  const { runId, status } = await startRun(rt, {
    projectId, input: inputOf(sc, over.idea), mode: 'batch', references: over.references ?? sc.references ?? 'on',
    scenarioAnswer: sc.answer ?? null, sink: sinkFor(events, timings, started, opts.log), engine: opts.engine,
  });
  return { projectId, runId, status, state: await stateOf(rt, runId, opts.engine), events, timings, rt };
}

/** S23: an interactive run, restarted while it waits at `at`, then answered as a person would (approve as written, pick the first ready concept). */
async function interactiveRun(rt0: Runtime, sc: Scenario, at: string, opts: ScenarioOptions): Promise<OneRun & { resumed: boolean }> {
  let rt = rt0;
  const projectId = await newProject(rt, sc);
  const events: RunEvent[] = [];
  const timings: OneRun['timings'] = {};
  const sink = sinkFor(events, timings, Date.now(), opts.log);
  let { runId, status } = await startRun(rt, { projectId, input: inputOf(sc), mode: 'interactive', references: sc.references ?? 'on', sink });
  let restarted = false;
  let resumed = false;
  for (let guard = 0; status === 'interrupted' && guard < 8; guard++) {
    const pending = (await readRunRecord(rt.store, projectId, runId))?.interrupt;
    if (!pending) break;
    if (pending.kind === at && !restarted) {
      if (!opts.restart) throw new Error(`${sc.id} needs a restart hook`);
      opts.log?.(`  · restarting at ${at}`);
      rt = await opts.restart(rt);
      restarted = true;
    }
    let value: ResumeValue;
    if (pending.kind === 'question') value = { kind: 'question', answer: sc.answer ?? null };
    else if (pending.kind === 'approve_brief') {
      const s = await stateOf(rt, runId);
      value = { kind: 'approve_brief', brief: { audience: s.brief!.audience, coreMessage: s.brief!.coreMessage }, facts: s.facts.map((f) => ({ id: f.id, approved: f.approved, claim: f.claim })) };
    } else {
      const s = await stateOf(rt, runId);
      const ready = s.concepts.find((c) => SHOWN_STATUSES.includes(s.branches[c.id]?.status ?? 'running'));
      if (!ready) break;
      value = { kind: 'pick_concept', action: 'pick', conceptId: ready.id };
    }
    const wasRestartStep = restarted && !resumed && pending.kind === at;
    status = (await resumeRun(rt, runId, value, sink)).status;
    // Resumed: the restarted runtime took the answer and the run moved past the step it stopped at.
    if (wasRestartStep) {
      const next = (await readRunRecord(rt.store, projectId, runId))?.interrupt?.kind;
      resumed = status !== 'failed' && next !== at;
    }
  }
  return { projectId, runId, status, state: await stateOf(rt, runId), events, timings, rt, resumed };
}

function collect(runs: OneRun[]): Pick<ScenarioResult, 'state' | 'designs' | 'reports'> {
  const many = runs.length > 1;
  const key = (i: number, id: string) => (many ? `r${i + 1}:${id}` : id);
  const designs: Record<string, Design> = {};
  const reports: Record<string, CheckReport> = {};
  const first = runs[0]!.state;
  const state: GraphState = many
    ? { ...first, concepts: [], branches: {}, costs: [], errors: [], conflicts: runs.flatMap((r) => r.state.conflicts) }
    : first;
  runs.forEach((r, i) => {
    for (const c of r.state.concepts) {
      const b = r.state.branches[c.id];
      if (many) {
        state.concepts.push({ ...c, id: key(i, c.id) });
        if (b) state.branches[key(i, c.id)] = { ...b, conceptId: key(i, c.id) };
      }
      if (b?.design && b.status !== 'failed') designs[key(i, c.id)] = b.design;
      const last = b?.reports.at(-1);
      if (last) reports[key(i, c.id)] = last;
    }
    if (many) { state.costs.push(...r.state.costs); state.errors.push(...r.state.errors); }
  });
  return { state, designs, reports };
}

/** The project's saved claim check (after finalize), or null. */
async function readClaims(rt: Runtime, projectId: string): Promise<ClaimReport | null> {
  const buf = await rt.store.readProjectFile(projectId, CLAIMS_FILE).catch(() => null);
  if (!buf) return null;
  try {
    const r = ClaimReportSchema.safeParse(JSON.parse(buf.toString('utf8')));
    return r.success ? r.data : null;
  } catch { return null; }
}

/**
 * A scenario on the two agents, up to the approved words: the design agent does not exist yet, so the scenario's own
 * criteria (about designs) cannot be checked. What phase 1 must give is.
 */
async function teamScenario(rt: Runtime, sc: Scenario, opts: ScenarioOptions, started: number): Promise<ScenarioRun> {
  const run = await batchRun(rt, sc, opts);
  const s = run.state as TeamState;
  const [metrics, trace, handover] = await Promise.all([
    readRunMetrics(rt.store, run.projectId, run.runId).catch(() => null), readTrace(rt.store, run.projectId, run.runId), rt.store.readProjectFile(run.projectId, HANDOVER_FILE).catch(() => null),
  ]);
  const paid = trace.reduce((a, t) => a + t.usd, 0);
  const costUsd = metrics?.costUsd ?? paid;
  const criteria: CriterionResult[] = [
    { kind: 'wordsChecked', pass: !!s.copy && !s.copyOpen.length, detail: s.copy ? s.copyOpen.join(' ') || `version ${s.copy.version}, ${s.facts.filter((f) => f.approved).length} facts` : 'no words' },
    { kind: 'showable', pass: !!s.copy?.showable.length, detail: s.copy?.showable.map((x) => x.what).join(' | ') || 'nothing to draw' },
    { kind: 'handover', pass: !!handover, detail: handover ? `${s.messages.at(-1)!.text.split(/\s+/).length} words written by the agent` : 'none' },
    ...s.concepts.slice(0, 1).map((c): CriterionResult => {
      const d = s.drafts[c.id], b = s.branches[c.id];
      return { kind: 'designed', pass: b?.status === 'ready' && !!d?.submitted, detail: d ? `${c.id} ${b?.status}: version ${d.used ?? '–'} of ${d.versions.length}, drawn ${d.draws} times, ${b?.reason ?? 'submitted by the designer'}` : 'no draft' };
    }),
    { kind: 'costAddsUp', pass: Math.abs(costUsd - paid) < 1e-6, detail: `$${costUsd.toFixed(6)} in the run, $${paid.toFixed(6)} in its trace` },
  ];
  return {
    id: sc.id, title: sc.title, criteria, costUsd, ms: Date.now() - started,
    runs: [{ projectId: run.projectId, runId: run.runId, status: run.status, metrics }],
    result: { ...collect([run]), trace, proposals: [], extra: {}, claims: [] }, ...(handover ? { handover: handover.toString('utf8') } : {}),
    drafts: Object.values(s.drafts ?? {}),
  };
}

/** Runs one scenario in-process on fresh projects and checks its criteria. */
export async function runScenario(rt: Runtime, sc: Scenario, opts: ScenarioOptions = {}): Promise<ScenarioRun> {
  const started = Date.now();
  if (opts.engine === 'team') return teamScenario(rt, sc, opts, started);
  const steps = sc.steps ?? [];
  const runs: OneRun[] = [];
  const extra: NonNullable<ScenarioResult['extra']> = {};
  let current = rt;

  const restartAt = steps.map((s) => RESTART.exec(s.action)?.[1]).find(Boolean);
  if (restartAt) {
    const r = await interactiveRun(current, sc, restartAt, opts);
    current = r.rt;
    runs.push(r);
    extra.resumedAfterRestart = r.resumed;
  } else if (sc.id === 'S21') {
    // References on, then off, for the same inputs (the similarity check itself arrives in spec 06).
    const ideas = [undefined, ...steps.map((s) => GENERATE.exec(s.action)?.[1]).filter((x): x is string => !!x)];
    for (const refs of ['on', 'off'] as const) {
      for (const [i, idea] of ideas.entries()) runs.push(await batchRun(current, sc, opts, { idea, references: refs, suffix: `-${refs}-${i + 1}` }));
    }
  } else {
    runs.push(await batchRun(current, sc, opts));
    for (const [i, step] of steps.entries()) {
      const idea = GENERATE.exec(step.action)?.[1];
      if (idea) runs.push(await batchRun(current, sc, opts, { idea, suffix: `-${i + 2}` }));
    }
  }

  const restyleStep = steps.map((s) => RESTYLE.exec(s.action)?.[1]).find(Boolean);
  const traced = runs.map((r) => ({ projectId: r.projectId, runId: r.runId }));
  if (restyleStep) {
    const { projectId } = runs[0]!;
    const design = await current.store.loadDesign(projectId);
    const before = textInventory(design);
    const events: RunEvent[] = [];
    const runId = `${runs[0]!.runId}-restyle`;
    traced.push({ projectId, runId });
    try {
      const out = await restyleTool.run({ instruction: restyleStep }, {
        rt: current, projectId, runId, message: restyleStep, format: design.format.kind,
        draft: new Draft(current, projectId, design), sink: { emit: (e) => events.push(e) },
        budget: new RunBudget(COST_CAP_USD[design.format.kind]), screenshots: 0, skipped: [], polishing: false,
      });
      extra.inventory = { before, after: out.endTurn ? textInventory(await current.store.loadDesign(projectId)) : null };
      opts.log?.(`  · restyle: ${out.text}`);
    } catch (e) {
      // In chat the loop reports a tool error to the model; here it is the scenario's result.
      extra.inventory = { before, after: null };
      opts.log?.(`  · restyle failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  extra.timings = runs[0]!.timings;
  const trace = (await Promise.all(traced.map((r) => readTrace(current.store, r.projectId, r.runId)))).flat();
  const metrics = await Promise.all(runs.map((r) => readRunMetrics(current.store, r.projectId, r.runId).catch(() => null)));
  const claims = (await Promise.all(runs.map((r) => readClaims(current, r.projectId)))).filter((c): c is ClaimReport => !!c);
  const result: ScenarioResult = {
    ...collect(runs), trace, proposals: runs.flatMap((r) => r.events.filter((e) => e.type === 'proposal')), extra, claims,
  };
  const criteria = (sc.checks ?? []).map((c) => ({ kind: c.kind, ...evaluateCriterion(c, result) }));
  const costUsd = runs.reduce((t, r, i) => t + (metrics[i]?.costUsd ?? r.state.costs.reduce((a, c) => a + c.usd, 0)), 0) + trace.filter((t) => t.node === 'restyle').reduce((a, t) => a + t.usd, 0);
  return {
    id: sc.id, title: sc.title, criteria, costUsd, ms: Date.now() - started,
    runs: runs.map((r, i) => ({ projectId: r.projectId, runId: r.runId, status: r.status, metrics: metrics[i] ?? null })), result,
  };
}

/** How a draft went, in the designer's own words: what it saw before each version. */
function draftLines(d: DraftRecord): string[] {
  const one = (t: string) => t.replace(/\s+/g, ' ');
  return [
    ...d.versions.map((v) => `  ${d.conceptId} v${v.n} ${v.by === 'draw' ? 'drawn' : `edited from v${v.from}`}${v.review ? `: ${one(v.review)}` : ''}${v.blocked.length ? `\n      blocked: ${one(v.blocked.join(' | '))}` : ''}`),
    ...(d.lastReview ? [`  ${d.conceptId} submitted: ${one(d.lastReview)}`] : []),
  ];
}

/** The lines run-scenario prints. */
export function formatScenarioRun(r: ScenarioRun): string[] {
  const passed = r.criteria.filter((c) => c.pass).length;
  return [
    `${r.id} ${r.title}`,
    ...r.runs.map((x) => `  run ${x.runId} (project ${x.projectId}): ${x.status}`),
    ...r.criteria.map((c) => `  ${c.pass ? 'PASS' : 'FAIL'} ${c.kind}: ${c.detail}`),
    ...(r.drafts ?? []).flatMap(draftLines),
    ...(r.handover ? ['', ...r.handover.trimEnd().split('\n').map((l) => `  | ${l}`), ''] : []),
    `${passed}/${r.criteria.length} criteria passed · $${r.costUsd.toFixed(4)} · ${(r.ms / 1000).toFixed(1)} s`,
  ];
}
