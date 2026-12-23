import { Command } from '@langchain/langgraph';
import type { CopySheet, Engine, RunEvent, RunStatus } from '@vb/schema';
import type { Storage } from '@vb/store';
import { newRunId } from '../chat/runRegistry.ts';
import type { RunInput } from '../nodes/ingest.ts';
import type { Runtime } from '../runtime.ts';
import { teamGraph } from '../team/graph.ts';
import { activeTrace, observe, observeRun, readable, traceEvent, type Attributes, type Observation, type TraceRef, type TraceScope } from '../trace/langfuse.ts';
import { TEAM_ANSWERS, TEAM_CONTINUE, TEAM_FIRST_PART, TEAM_ROOT } from '../trace/names.ts';
import { runLogSink, writeRunMetrics } from '../metrics/metrics.ts';
import type { EventSink } from '../tools/types.ts';
import { budgetFor, forgetBudget, generationGraph, restoreBudget, type GenerationGraph } from './graph.ts';
import { ResumeError, validateResume, type InterruptKind, type InterruptValue, type ResumeValue } from './interrupts.ts';
import { askWrapUp, clearWrapUp, isStreaming, openSwitch, stopRun } from './stop.ts';
import type { GraphState } from './types.ts';

export { ResumeError, type ResumeValue } from './interrupts.ts';

export type RunRecord = {
  runId: string; projectId: string; status: RunStatus; interrupt?: InterruptValue; startedAt: string; updatedAt: string; mode: GraphState['mode'];
  /** Absent on classic runs. */
  engine?: 'team';
  /** Two agents: the run's place in Langfuse, so its later parts land in the same trace, also after a restart. */
  trace?: TraceRef;
  /** Two agents: how often the run was continued after a server stop. Its state then misses calls paid twice. */
  restarts?: number;
  /** Two agents: the draft the user picked, which the designer polishes now (or after the question that follows the pick). */
  polishing?: string;
};

const recordPath = (runId: string) => `runs/${runId}/run.json`;
const LATEST = 'runs/latest-generation.json';

export async function readRunRecord(store: Storage, projectId: string, runId: string): Promise<RunRecord | null> {
  const buf = await store.readProjectFile(projectId, recordPath(runId));
  return buf ? (JSON.parse(buf.toString('utf8')) as RunRecord) : null;
}

async function writeRunRecord(store: Storage, r: RunRecord): Promise<void> {
  await store.writeProjectFile(r.projectId, recordPath(r.runId), JSON.stringify(r, null, 2));
}

/** The project's latest generation run while it is running or waiting on the user; null otherwise. */
export async function activeRun(store: Storage, projectId: string): Promise<RunRecord | null> {
  const buf = await store.readProjectFile(projectId, LATEST);
  if (!buf) return null;
  const { runId } = JSON.parse(buf.toString('utf8')) as { runId: string };
  const r = await readRunRecord(store, projectId, runId);
  return r && (r.status === 'running' || r.status === 'interrupted') ? r : null;
}

type RunOpts = { graph?: GenerationGraph };
const graphOf = (rt: Runtime, engine: Engine | undefined): GenerationGraph => (engine === 'team' ? teamGraph(rt) : generationGraph(rt));
/** The graph a saved run belongs to, when only its id is known. The two graphs share one checkpoint file. */
async function graphOfRun(rt: Runtime, runId: string, opts: RunOpts): Promise<GenerationGraph> {
  if (opts.graph) return opts.graph;
  const classic = generationGraph(rt);
  const saved = typeof classic.checkpointer === 'object' ? await classic.checkpointer.getTuple(threadOf(runId)) : undefined;
  return graphOf(rt, saved?.checkpoint.channel_values.engine as Engine | undefined);
}
const threadOf = (runId: string) => ({ configurable: { thread_id: runId } });

async function setStatus(rt: Runtime, sink: EventSink, r: RunRecord, status: RunStatus, interrupt?: InterruptValue): Promise<RunRecord> {
  const next: RunRecord = { ...r, status, updatedAt: new Date().toISOString() };
  if (interrupt) next.interrupt = interrupt; else delete next.interrupt;
  await writeRunRecord(rt.store, next);
  sink.emit({ type: 'run_status', runId: r.runId, status });
  return next;
}

async function pendingInterrupt(graph: GenerationGraph, runId: string): Promise<InterruptValue | null> {
  const st = await graph.getState(threadOf(runId));
  const first = st.tasks.flatMap((t) => t.interrupts ?? [])[0];
  return first ? (first.value as InterruptValue) : null;
}

type LoggedSink = ReturnType<typeof runLogSink>;
/** Every event of a generation run goes to the client and, timed, to runs/<id>/timeline.jsonl (for metrics.json). */
const logged = (rt: Runtime, projectId: string, runId: string, sink: EventSink): LoggedSink => runLogSink(rt.store, projectId, runId, sink);

/** Writes runs/<id>/metrics.json at a stop of the run (vb4 PLAN P0.3). Metrics never fail the run. */
async function recordMetrics(rt: Runtime, graph: GenerationGraph, runId: string, sink: LoggedSink): Promise<void> {
  try {
    await sink.flush();
    const values = (await graph.getState(threadOf(runId))).values as GraphState;
    const record = values.projectId ? await readRunRecord(rt.store, values.projectId, runId) : null;
    if (!record) return;
    await writeRunMetrics(rt.store, record, values);
  } catch (err) {
    console.error('[metrics]', err instanceof Error ? err.message : err);
  }
}

/** What this part of the run gave the user: the card it waits on, or the concept that was saved. */
async function runOutput(rt: Runtime, graph: GenerationGraph, record: RunRecord, status: RunStatus): Promise<Record<string, unknown>> {
  if (status === 'interrupted') return { status, waitingFor: (await readRunRecord(rt.store, record.projectId, record.runId))?.interrupt };
  const v = (await graph.getState(threadOf(record.runId))).values as Partial<GraphState> & { copy?: CopySheet };
  const saved = v.concepts?.find((c) => c.id === v.chosenConceptId);
  return { status, ...(saved ? { savedConcept: saved } : v.copy ? { words: v.copy } : {}), ...(v.errors?.length ? { errors: readable(v.errors) } : {}) };
}

/** How a part of a run shows in Langfuse; `event` is the user's answer that started it (two agents). */
type PartTrace = { name: string; input: unknown; format: string; event?: string };

/** Streams the graph until it ends or waits on the user, forwarding node events, and records the outcome. */
async function drive(rt: Runtime, graph: GenerationGraph, input: unknown, record: RunRecord, sink: LoggedSink, trace: PartTrace): Promise<RunStatus> {
  const scope = { projectId: record.projectId, runId: record.runId, tags: ['generation', trace.format, `engine:${record.engine ?? 'classic'}`] };
  const attrs = () => ({ input: trace.input });
  const work = async (o: Observation): Promise<RunStatus> => {
    const s = await driveOnce(rt, graph, input, record, sink);
    const shown = await runOutput(rt, graph, record, s).catch(() => ({ status: s }));
    o.update(() => ({ output: shown, ...(s === 'failed' ? { level: 'ERROR', statusMessage: 'the run failed' } : {}) }));
    return s;
  };
  const status = record.engine === 'team' ? await inOneTrace(rt, record, trace, scope, attrs, work) : await observeRun(trace.name, 'chain', scope, attrs, work);
  await recordMetrics(rt, graph, record.runId, sink);
  return status;
}

/**
 * A two-agent run is one trace: its first part opens it and notes where it is on the run's record; every later part goes
 * under that, also in another process.
 */
async function inOneTrace(rt: Runtime, record: RunRecord, part: PartTrace, scope: TraceScope, attrs: () => Attributes, work: (o: Observation) => Promise<RunStatus>): Promise<RunStatus> {
  if (record.trace) {
    if (part.event) traceEvent(part.event, scope, attrs, record.trace);
    return observeRun(part.name, 'chain', scope, attrs, work, record.trace);
  }
  return observeRun(TEAM_ROOT, 'chain', scope, attrs, async (root) => {
    const at = activeTrace();
    if (at) {
      record.trace = at;
      await writeRunRecord(rt.store, record);
    }
    return observe(part.name, 'chain', attrs, (o) => work({ update: (next) => { o.update(next); root.update(next); } }));
  });
}

async function driveOnce(rt: Runtime, graph: GenerationGraph, input: unknown, record: RunRecord, sink: EventSink): Promise<RunStatus> {
  const abort = openSwitch(record.runId);
  const cancelled = async () => {
    forgetBudget(record.runId);
    await setStatus(rt, sink, record, 'cancelled');
    return 'cancelled' as const;
  };
  try {
    const stream = await graph.stream(input as never, { ...threadOf(record.runId), streamMode: ['custom', 'updates'], recursionLimit: 200, signal: abort.signal });
    for await (const chunk of stream) {
      if (abort.signal.aborted) return await cancelled();
      const [mode, data] = chunk as unknown as [string, unknown];
      if (mode === 'custom') sink.emit(data as RunEvent);
    }
    if (abort.signal.aborted) return await cancelled();
    const st = await graph.getState(threadOf(record.runId));
    const values = st.values as GraphState;
    sink.emit({ type: 'cost_update', totalUsd: budgetFor(values).totalUsd });
    const pending = await pendingInterrupt(graph, record.runId);
    if (pending) {
      sink.emit({ type: 'interrupt', kind: pending.kind, data: pending.data });
      await setStatus(rt, sink, record, 'interrupted', pending);
      return 'interrupted';
    }
    forgetBudget(record.runId);
    const status: RunStatus = values.halt === 'needs_text' ? 'needs_text' : 'done';
    await setStatus(rt, sink, record, status);
    return status;
  } catch (err) {
    if (abort.signal.aborted) return await cancelled();
    const message = err instanceof Error ? err.message : String(err);
    console.error('[graph]', err);
    sink.emit({ type: 'error', error: { node: 'graph', message, retryable: false } });
    forgetBudget(record.runId);
    await setStatus(rt, sink, record, 'failed');
    return 'failed';
  } finally {
    abort.close();
    clearWrapUp(record.runId);
  }
}

export async function startRun(rt: Runtime, args: {
  projectId: string; input: RunInput; mode: 'interactive' | 'batch'; references?: 'on' | 'off'; scenarioAnswer?: string | null; sink: EventSink;
  /** Default classic. `team`: the two agents (docs/two-agent-plan.md), single posts only. */
  engine?: Engine;
}, opts: RunOpts = {}): Promise<{ runId: string; status: RunStatus }> {
  const team = args.engine === 'team';
  if (team && args.input.format !== 'single') throw new Error('The two agents make single posts only; carousels use the classic engine');
  const graph = opts.graph ?? graphOf(rt, args.engine);
  const runId = newRunId();
  const now = new Date().toISOString();
  const record: RunRecord = { runId, projectId: args.projectId, status: 'running', startedAt: now, updatedAt: now, mode: args.mode, ...(team ? { engine: 'team' as const } : {}) };
  const sink = logged(rt, args.projectId, runId, args.sink);
  await rt.store.writeProjectFile(args.projectId, LATEST, JSON.stringify({ runId }));
  await setStatus(rt, sink, record, 'running');
  const initial: Partial<GraphState> & { engine?: 'team' } = {
    runId, projectId: args.projectId, mode: args.mode, input: args.input, references: args.references ?? 'on',
    scenarioAnswer: args.scenarioAnswer ?? null, ...(team ? { engine: 'team' } : {}),
  };
  return { runId, status: await drive(rt, graph, initial, record, sink, { name: team ? TEAM_FIRST_PART : 'generate-post', input: args.input, format: args.input.format }) };
}

/** The project a run belongs to (from its checkpoint), or a 404 ResumeError. */
export async function projectOfRun(rt: Runtime, runId: string, opts: RunOpts = {}): Promise<string> {
  const graph = await graphOfRun(rt, runId, opts);
  const values = (await graph.getState(threadOf(runId))).values as Partial<GraphState>;
  if (!values.projectId) throw new ResumeError(404, { error: 'unknown_run', runId });
  return values.projectId;
}

/** Throws a ResumeError when the run cannot take this answer (unknown or cancelled run, wrong kind, invalid edits). */
export async function checkResume(rt: Runtime, runId: string, value: ResumeValue, opts: RunOpts = {}): Promise<{ projectId: string; record: RunRecord }> {
  const graph = await graphOfRun(rt, runId, opts);
  const projectId = await projectOfRun(rt, runId, { graph });
  const record = await readRunRecord(rt.store, projectId, runId);
  if (!record) throw new ResumeError(404, { error: 'unknown_run', runId });
  if (record.status === 'cancelled') throw new ResumeError(409, { error: 'cancelled', runId });
  const pending = await pendingInterrupt(graph, runId);
  const values = (await graph.getState(threadOf(runId))).values as GraphState;
  validateResume(values, (pending?.kind ?? null) as InterruptKind | null, value);
  return { projectId, record };
}

/** Answers the interrupt the run waits on. Refuses (ResumeError) a wrong kind, a cancelled run or invalid edits. */
export async function resumeRun(rt: Runtime, runId: string, value: ResumeValue, sink: EventSink, opts: RunOpts = {}): Promise<{ status: RunStatus }> {
  const graph = await graphOfRun(rt, runId, opts);
  const { record } = await checkResume(rt, runId, value, { graph });
  const log = logged(rt, record.projectId, runId, sink);
  const picked = record.engine === 'team' && value.kind === 'pick_concept' && value.action === 'pick' ? { polishing: value.conceptId } : {};
  const running = await setStatus(rt, log, { ...record, ...picked }, 'running');
  const state = (await graph.getState(threadOf(runId))).values as GraphState;
  const { format } = state.input;
  let trace: PartTrace = { name: 'continue-post', input: value, format };
  if (record.engine === 'team') {
    await restoreBudget(rt, state);
    const answer = TEAM_ANSWERS[value.kind === 'approve_copy' && value.action === 'change' ? 'change_copy' : value.kind];
    if (answer) trace = { ...trace, name: answer.part, event: answer.event };
  }
  return { status: await drive(rt, graph, new Command({ resume: value }), running, log, trace) };
}

/**
 * Continues a two-agent run that a server stop broke off (status `stopped`) from its last saved step: finished drafts
 * and finished AI calls are not repeated. Only the user starts this: it spends money. Refuses another status, a classic
 * run, or a project that has started another run since.
 */
export async function continueRun(rt: Runtime, runId: string, sink: EventSink, opts: RunOpts = {}): Promise<{ status: RunStatus }> {
  const graph = await graphOfRun(rt, runId, opts);
  const projectId = await projectOfRun(rt, runId, { graph });
  const record = await readRunRecord(rt.store, projectId, runId);
  if (!record) throw new ResumeError(404, { error: 'unknown_run', runId });
  if (record.engine !== 'team' || record.status !== 'stopped') throw new ResumeError(409, { error: 'not_stopped', status: record.status });
  const other = await activeRun(rt.store, projectId);
  if (other && other.runId !== runId) throw new ResumeError(409, { error: 'project_busy', runId: other.runId });
  const state = (await graph.getState(threadOf(runId))).values as GraphState;
  // From trace.jsonl: the saved state lacks what a draft paid before the stop.
  forgetBudget(runId);
  await restoreBudget(rt, state);
  await rt.store.writeProjectFile(projectId, LATEST, JSON.stringify({ runId }));
  const log = logged(rt, projectId, runId, sink);
  const running = await setStatus(rt, log, { ...record, restarts: (record.restarts ?? 0) + 1 }, 'running');
  return { status: await drive(rt, graph, null, running, log, { name: TEAM_CONTINUE.part, event: TEAM_CONTINUE.event, input: { continued: runId }, format: state.input.format }) };
}

/**
 * "Stop and keep this" (plan phase 5): the designer polishing a two-agent run ends before its next AI call, and the run saves
 * the best version it has. Refuses a run that is not polishing in this process.
 */
export async function finishPolish(rt: Runtime, runId: string, opts: RunOpts = {}): Promise<{ ok: true }> {
  const projectId = await projectOfRun(rt, runId, opts);
  const record = await readRunRecord(rt.store, projectId, runId);
  if (!record) throw new ResumeError(404, { error: 'unknown_run', runId });
  if (record.engine !== 'team' || record.status !== 'running') throw new ResumeError(409, { error: 'not_polishing', status: record.status });
  const graph = await graphOfRun(rt, runId, opts);
  const values = (await graph.getState(threadOf(runId))).values as Partial<GraphState>;
  if (!values.chosenConceptId && !values.chosenConceptIds?.length) throw new ResumeError(409, { error: 'not_polishing', status: record.status });
  if (!askWrapUp(runId)) throw new ResumeError(409, { error: 'not_streaming', runId });
  return { ok: true };
}

/** The project's latest two-agent run if a server stop broke it off (status `stopped`): it can continue. */
export async function stoppedRun(store: Storage, projectId: string): Promise<RunRecord | null> {
  const buf = await store.readProjectFile(projectId, LATEST);
  if (!buf) return null;
  const { runId } = JSON.parse(buf.toString('utf8')) as { runId: string };
  const r = await readRunRecord(store, projectId, runId);
  return r?.status === 'stopped' ? r : null;
}

/** Stops the run: a streaming run stops before its next step (and records itself cancelled); a waiting one is marked cancelled. */
export async function cancelRun(rt: Runtime, runId: string, opts: RunOpts = {}): Promise<RunRecord> {
  stopRun(runId);
  const projectId = await projectOfRun(rt, runId, opts);
  const record = await readRunRecord(rt.store, projectId, runId);
  if (!record) throw new ResumeError(404, { error: 'unknown_run', runId });
  const next: RunRecord = { ...record, status: 'cancelled', updatedAt: new Date().toISOString() };
  delete next.interrupt;
  await writeRunRecord(rt.store, next);
  forgetBudget(runId);
  return next;
}

/**
 * At server start: a run whose record still says running was stopped by the restart. If its checkpoint waits at an
 * interrupt it becomes interrupted (the cards come back); otherwise it stopped mid-step. A classic run then becomes
 * failed; a two-agent run, which saves every step, becomes stopped and can continue (continueRun). Either way the project
 * is free for a new run. Nothing continues by itself, because that would spend money without asking.
 */
export async function recoverRuns(rt: Runtime, opts: RunOpts = {}): Promise<{ interrupted: number; failed: number; stopped: number }> {
  const out = { interrupted: 0, failed: 0, stopped: 0 };
  for (const p of await rt.store.listProjects()) {
    const r = await activeRun(rt.store, p.id);
    if (!r || r.status !== 'running' || isStreaming(r.runId)) continue;
    const graph = opts.graph ?? graphOf(rt, r.engine);
    const pending = await pendingInterrupt(graph, r.runId).catch(() => null);
    const status = pending ? 'interrupted' : r.engine === 'team' ? 'stopped' : 'failed';
    const next: RunRecord = { ...r, status, updatedAt: new Date().toISOString() };
    if (pending) next.interrupt = pending; else delete next.interrupt;
    await writeRunRecord(rt.store, next);
    const values = (await graph.getState(threadOf(r.runId)).catch(() => null))?.values as GraphState | undefined;
    await writeRunMetrics(rt.store, next, values?.projectId ? values : null).catch((e: unknown) => console.error('[metrics]', e instanceof Error ? e.message : e));
    out[status]++;
  }
  return out;
}
