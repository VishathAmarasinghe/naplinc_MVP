import { Command } from '@langchain/langgraph';
import type { RunEvent, RunStatus, Storyline } from '@vb/schema';
import type { Storage } from '@vb/store';
import { newRunId } from '../chat/jobs.ts';
import type { RunInput } from '../nodes/ingest.ts';
import type { Runtime } from '../runtime.ts';
import { teamGraph, type TeamGraph } from '../team/graph.ts';
import { activeTrace, observe, observeRun, readable, traceEvent, type Attributes, type Observation, type TraceRef, type TraceScope } from '../trace/langfuse.ts';
import { TEAM_ANSWERS, TEAM_CONTINUE, TEAM_FIRST_PART, TEAM_ROOT } from '../trace/names.ts';
import { runLogSink, writeRunMetrics } from '../metrics/metrics.ts';
import type { EventSink } from '../tools/types.ts';
import { budgetFor, forgetBudget, restoreBudget } from './steps.ts';
import { ResumeError, type pickConceptPayload, validateResume, type InterruptKind, type InterruptValue, type ResumeValue } from './interrupts.ts';
import { type WordsDraft } from './wordsDraft.ts';
import { askWrapUp, clearWrapUp, isStreaming, openSwitch, OutOfCreditsError, stopRun } from './stop.ts';
import type { GraphState } from './types.ts';

export { ResumeError, type ResumeValue } from './interrupts.ts';

export type RunRecord = {
  runId: string; projectId: string; status: RunStatus; interrupt?: InterruptValue; startedAt: string; updatedAt: string; mode: GraphState['mode'];
  /** The run's place in Langfuse, so its later parts land in the same trace, also after a restart. */
  trace?: TraceRef;
  /** How often the run was continued after a server stop. Its state then misses calls paid twice. */
  restarts?: number;
  /** The draft the user picked, which the designer polishes now (or after the question that follows the pick). */
  polishing?: string;
  /** What is known of the slides since the pick, so the screen can show them before the first new one is drawn. */
  drawing?: { conceptId: string; slides: { id: string; title: string }[]; pictures: Record<string, string> };
  /** What the user changed in the words and did not send yet. */
  draft?: WordsDraft;
};

/** The slides of the picked look. A mixed cover is drawn again, so its old picture is not shown as if it were the one. */
function drawingOf(data: unknown, conceptId: string, mix: boolean): NonNullable<RunRecord['drawing']> {
  const shown = data as Partial<ReturnType<typeof pickConceptPayload>> | undefined;
  const slides = shown?.slides ?? [];
  const pictures = { ...shown?.concepts?.find((c) => c.id === conceptId)?.pictures };
  if (mix && slides[0]) delete pictures[slides[0].id];
  return { conceptId, slides, pictures };
}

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

type RunOpts = { graph?: TeamGraph };
const graphOf = (rt: Runtime, opts: RunOpts): TeamGraph => opts.graph ?? teamGraph(rt);
const threadOf = (runId: string) => ({ configurable: { thread_id: runId } });

async function setStatus(rt: Runtime, sink: EventSink, r: RunRecord, status: RunStatus, interrupt?: InterruptValue): Promise<RunRecord> {
  const next: RunRecord = { ...r, status, updatedAt: new Date().toISOString() };
  if (interrupt) next.interrupt = interrupt; else delete next.interrupt;
  await writeRunRecord(rt.store, next);
  sink.emit({ type: 'run_status', runId: r.runId, status });
  return next;
}

async function pendingInterrupt(graph: TeamGraph, runId: string): Promise<InterruptValue | null> {
  const st = await graph.getState(threadOf(runId));
  const first = st.tasks.flatMap((t) => t.interrupts ?? [])[0];
  return first ? (first.value as InterruptValue) : null;
}

type LoggedSink = ReturnType<typeof runLogSink>;
/** Every event of a generation run goes to the client and, timed, to runs/<id>/timeline.jsonl (for metrics.json). */
const logged = (rt: Runtime, projectId: string, runId: string, sink: EventSink): LoggedSink => runLogSink(rt.store, projectId, runId, sink);

/** Writes runs/<id>/metrics.json at a stop of the run (vb4 PLAN P0.3). Metrics never fail the run. */
async function recordMetrics(rt: Runtime, graph: TeamGraph, runId: string, sink: LoggedSink): Promise<void> {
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
async function runOutput(rt: Runtime, graph: TeamGraph, record: RunRecord, status: RunStatus): Promise<Record<string, unknown>> {
  if (status === 'interrupted') return { status, waitingFor: (await readRunRecord(rt.store, record.projectId, record.runId))?.interrupt };
  const v = (await graph.getState(threadOf(record.runId))).values as Partial<GraphState> & { storyline?: Storyline };
  const saved = v.concepts?.find((c) => c.id === v.chosenConceptId);
  return { status, ...(saved ? { savedConcept: saved } : v.storyline ? { words: v.storyline } : {}), ...(v.errors?.length ? { errors: readable(v.errors) } : {}) };
}

/** How a part of a run shows in Langfuse; `event` is the user's answer that started it. */
type PartTrace = { name: string; input: unknown; event?: string };

/** Streams the graph until it ends or waits on the user, forwarding node events, and records the outcome. */
async function drive(rt: Runtime, graph: TeamGraph, input: unknown, record: RunRecord, sink: LoggedSink, trace: PartTrace): Promise<RunStatus> {
  const scope = { projectId: record.projectId, runId: record.runId, tags: ['generation'] };
  const attrs = () => ({ input: trace.input });
  const work = async (o: Observation): Promise<RunStatus> => {
    const s = await driveOnce(rt, graph, input, record, sink);
    const shown = await runOutput(rt, graph, record, s).catch(() => ({ status: s }));
    o.update(() => ({ output: shown, ...(s === 'failed' ? { level: 'ERROR', statusMessage: 'the run failed' } : {}) }));
    return s;
  };
  const status = await inOneTrace(rt, record, trace, scope, attrs, work);
  await recordMetrics(rt, graph, record.runId, sink);
  return status;
}

/**
 * A run is one trace: its first part opens it and notes where it is on the run's record; every later part goes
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

async function driveOnce(rt: Runtime, graph: TeamGraph, input: unknown, record: RunRecord, sink: EventSink): Promise<RunStatus> {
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
    const noCredits = err instanceof OutOfCreditsError;
    if (!noCredits) console.error('[graph]', err);
    sink.emit({ type: 'error', error: { node: 'graph', message, retryable: noCredits } });
    forgetBudget(record.runId);
    // Stopped, not failed: continueRun takes it up from its last saved step.
    const status: RunStatus = noCredits ? 'stopped' : 'failed';
    await setStatus(rt, sink, record, status);
    return status;
  } finally {
    abort.close();
    clearWrapUp(record.runId);
  }
}

export async function startRun(rt: Runtime, args: {
  projectId: string; input: RunInput; mode: 'interactive' | 'batch'; scenarioAnswer?: string | null; sink: EventSink;
}, opts: RunOpts = {}): Promise<{ runId: string; status: RunStatus }> {
  const graph = graphOf(rt, opts);
  const runId = newRunId();
  const now = new Date().toISOString();
  const record: RunRecord = { runId, projectId: args.projectId, status: 'running', startedAt: now, updatedAt: now, mode: args.mode };
  const sink = logged(rt, args.projectId, runId, args.sink);
  await rt.store.writeProjectFile(args.projectId, LATEST, JSON.stringify({ runId }));
  await setStatus(rt, sink, record, 'running');
  const initial: Partial<GraphState> = {
    runId, projectId: args.projectId, mode: args.mode, input: args.input, scenarioAnswer: args.scenarioAnswer ?? null,
  };
  return { runId, status: await drive(rt, graph, initial, record, sink, { name: TEAM_FIRST_PART, input: args.input }) };
}

/** The project a run belongs to (from its checkpoint), or a 404 ResumeError. */
export async function projectOfRun(rt: Runtime, runId: string, opts: RunOpts = {}): Promise<string> {
  const graph = graphOf(rt, opts);
  const values = (await graph.getState(threadOf(runId))).values as Partial<GraphState>;
  if (!values.projectId) throw new ResumeError(404, { error: 'unknown_run', runId });
  return values.projectId;
}

/** Throws a ResumeError when the run cannot take this answer (unknown or cancelled run, wrong kind, invalid edits). */
export async function checkResume(rt: Runtime, runId: string, value: ResumeValue, opts: RunOpts = {}): Promise<{ projectId: string; record: RunRecord }> {
  const graph = graphOf(rt, opts);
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
  const graph = graphOf(rt, opts);
  const { record } = await checkResume(rt, runId, value, { graph });
  const log = logged(rt, record.projectId, runId, sink);
  const picked = value.kind === 'pick_concept' && value.action !== 'more' ? { polishing: value.conceptId, drawing: drawingOf(record.interrupt?.data, value.conceptId, value.action === 'mix') } : {};
  const running = await setStatus(rt, log, { ...record, ...picked }, 'running');
  const state = (await graph.getState(threadOf(runId))).values as GraphState;
  await restoreBudget(rt, state);
  const answer = TEAM_ANSWERS[value.kind === 'approve_copy' && value.action === 'change' ? 'change_copy' : value.kind];
  const trace: PartTrace = { name: answer.part, event: answer.event, input: value };
  return { status: await drive(rt, graph, new Command({ resume: value }), running, log, trace) };
}

/**
 * Continues a run that a server stop broke off (status `stopped`) from its last saved step: finished drafts
 * and finished AI calls are not repeated. Only the user starts this: it spends money. Refuses another status, or a project that has started another run since.
 */
export async function continueRun(rt: Runtime, runId: string, sink: EventSink, opts: RunOpts = {}): Promise<{ status: RunStatus }> {
  const graph = graphOf(rt, opts);
  const projectId = await projectOfRun(rt, runId, { graph });
  const record = await readRunRecord(rt.store, projectId, runId);
  if (!record) throw new ResumeError(404, { error: 'unknown_run', runId });
  if (record.status !== 'stopped') throw new ResumeError(409, { error: 'not_stopped', status: record.status });
  const other = await activeRun(rt.store, projectId);
  if (other && other.runId !== runId) throw new ResumeError(409, { error: 'project_busy', runId: other.runId });
  const state = (await graph.getState(threadOf(runId))).values as GraphState;
  // From trace.jsonl: the saved state lacks what a draft paid before the stop.
  forgetBudget(runId);
  await restoreBudget(rt, state);
  await rt.store.writeProjectFile(projectId, LATEST, JSON.stringify({ runId }));
  const log = logged(rt, projectId, runId, sink);
  const running = await setStatus(rt, log, { ...record, restarts: (record.restarts ?? 0) + 1 }, 'running');
  return { status: await drive(rt, graph, null, running, log, { name: TEAM_CONTINUE.part, event: TEAM_CONTINUE.event, input: { continued: runId } }) };
}

/**
 * "Stop and keep this" (plan phase 5): the designer polishing a run ends before its next AI call, and the run saves
 * the best version it has. Refuses a run that is not polishing in this process.
 */
export async function finishPolish(rt: Runtime, runId: string, opts: RunOpts = {}): Promise<{ ok: true }> {
  const projectId = await projectOfRun(rt, runId, opts);
  const record = await readRunRecord(rt.store, projectId, runId);
  if (!record) throw new ResumeError(404, { error: 'unknown_run', runId });
  if (record.status !== 'running') throw new ResumeError(409, { error: 'not_polishing', status: record.status });
  const graph = graphOf(rt, opts);
  const values = (await graph.getState(threadOf(runId))).values as Partial<GraphState>;
  if (!values.chosenConceptId && !values.chosenConceptIds?.length) throw new ResumeError(409, { error: 'not_polishing', status: record.status });
  if (!askWrapUp(runId)) throw new ResumeError(409, { error: 'not_streaming', runId });
  return { ok: true };
}

/** The project's latest run if a server stop broke it off (status `stopped`): it can continue. */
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
 * interrupt it becomes interrupted (the cards come back); otherwise it stopped mid-step and becomes
 * stopped: every step is saved, so it can continue (continueRun). Either way the project is free for a new run. Nothing continues by itself, because that would spend money without asking.
 */
export async function recoverRuns(rt: Runtime, opts: RunOpts = {}): Promise<{ interrupted: number; stopped: number }> {
  const out = { interrupted: 0, stopped: 0 };
  for (const p of await rt.store.listProjects()) {
    const r = await activeRun(rt.store, p.id);
    if (!r || r.status !== 'running' || isStreaming(r.runId)) continue;
    const graph = graphOf(rt, opts);
    const pending = await pendingInterrupt(graph, r.runId).catch(() => null);
    const status = pending ? 'interrupted' : 'stopped';
    const next: RunRecord = { ...r, status, updatedAt: new Date().toISOString() };
    if (pending) next.interrupt = pending; else delete next.interrupt;
    await writeRunRecord(rt.store, next);
    const values = (await graph.getState(threadOf(r.runId)).catch(() => null))?.values as GraphState | undefined;
    await writeRunMetrics(rt.store, next, values?.projectId ? values : null).catch((e: unknown) => console.error('[metrics]', e instanceof Error ? e.message : e));
    out[status]++;
  }
  return out;
}
