import { PLATFORM_DEFAULT, RunMetricsSchema, type BranchMetrics, type CheckReport, type DraftMetrics, type RunEvent, type RunMetrics, type TeamMessage } from '@vb/schema';
import type { Storage } from '@vb/store';
import type { GraphState } from '../graph/types.ts';
import type { EventSink } from '../tools/types.ts';
import { readTrace, type TraceEntry } from '../trace/trace.ts';

/**
 * Run metrics (vb4 PLAN P0.3). The run's events are logged with their time to runs/<runId>/timeline.jsonl as they stream
 * (they survive interrupts and server restarts); at every stop of the run, metrics.json is computed from that log, the
 * model trace, the graph state and the saved rounds.
 */

/** One logged event: its time (epoch ms) and the event, trimmed to what the metrics read. */
export type RunLogLine = { t: number; e: { type: string; [k: string]: unknown } };
export type RunMetricsRecord = { runId: string; projectId: string; mode: 'interactive' | 'batch'; status: string; startedAt: string; updatedAt: string; restarts?: number };
export type MetricsInput = {
  record: RunMetricsRecord;
  events: RunLogLine[];
  trace: TraceEntry[];
  state: Partial<GraphState> | null;
  /** By concept id: the check report of each saved round (concepts/<id>/rounds/<R>/checks.json). */
  rounds: Record<string, { round: number; report: CheckReport }[]>;
};

export const TIMELINE_FILE = (runId: string) => `runs/${runId}/timeline.jsonl`;
export const METRICS_FILE = (runId: string) => `runs/${runId}/metrics.json`;
/** Rounds looked for under concepts/<id>/rounds/ (first draft, 2 fixes, fallback, then a carousel's own rounds). */
const MAX_ROUNDS_ON_DISK = 12;
const REPAIR = 'Your previous output was invalid';
const TIMEOUT = /timed out|timeout/i;
const AFTER_PICK = new Set(['build_carousel', 'polish', 'finalize']);
/** Where the designs start after the user approved: the classic run picks its references, the two agents plan directions. */
const CONTINUE = new Set(['pick_library', 'directions']);

/** What is kept of an event in the log: the metrics need no thumbnails, interrupt payloads or message text. */
function trim(e: RunEvent): RunLogLine['e'] | null {
  switch (e.type) {
    case 'step_started': case 'step_done': case 'review_done': case 'fix_started': case 'run_status':
      return e;
    case 'interrupt':
      return { type: e.type, kind: e.kind };
    case 'concept_ready':
      return { type: e.type, conceptId: e.conceptId };
    case 'error':
      return { type: e.type, node: e.error.node, ...(e.error.branch ? { branch: e.error.branch } : {}) };
    default:
      return null;
  }
}

/**
 * Passes every event on to `sink` and appends the timed ones to the run's timeline.jsonl. Appends are chained so they
 * land in order; `flush` waits for them. A write error never reaches the run.
 */
export function runLogSink(store: Storage, projectId: string, runId: string, sink: EventSink): EventSink & {
  flush(): Promise<void>;
  /** Logs an event without sending it (a chat edit's start and end, which the client has no event for). */
  mark(e: RunLogLine['e']): void;
} {
  let chain: Promise<void> = Promise.resolve();
  const log = (e: RunLogLine['e']) => {
    const line: RunLogLine = { t: Date.now(), e };
    chain = chain.then(() => store.appendProjectLine(projectId, TIMELINE_FILE(runId), line)).catch(() => {});
  };
  return {
    emit(e) {
      sink.emit(e);
      const kept = trim(e);
      if (kept) log(kept);
    },
    mark: log,
    flush: () => chain,
  };
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
const str = (v: unknown) => (typeof v === 'string' ? v : undefined);

/** The pure computation of metrics.json; see RunMetricsSchema for what each field means. */
export function computeRunMetrics(input: MetricsInput): RunMetrics {
  const { record, trace, state } = input;
  const events = [...input.events].sort((a, b) => a.t - b.t);
  const t0 = events[0]?.t ?? Date.parse(record.startedAt);
  const tEnd = events.at(-1)?.t ?? t0;

  // Waits on the user: from an interrupt to the next "running".
  const waits: { kind: string; from: number; to: number | null }[] = [];
  for (const { t, e } of events) {
    if (e.type === 'interrupt') waits.push({ kind: str(e.kind) ?? 'unknown', from: t, to: null });
    else if (e.type === 'run_status' && e.status === 'running') {
      const open = waits.at(-1);
      if (open && open.to === null) open.to = t;
    }
  }
  const closed = waits.filter((w): w is { kind: string; from: number; to: number } => w.to !== null);
  /** Time since the start with the waits on the user left out. */
  const activeAt = (t: number) => t - t0 - closed.reduce((sum, w) => sum + Math.max(0, Math.min(t, w.to) - w.from), 0);

  const continueIdx = events.findIndex((x) => x.e.type === 'step_started' && CONTINUE.has(str(x.e.node) ?? ''));
  const continueT = continueIdx < 0 ? null : events[continueIdx]!.t;
  // The first picker: concepts shown after Continue and before the pick (an event index: times can tie to the ms).
  const found = events.findIndex((x, i) => i > continueIdx && (
    (x.e.type === 'interrupt' && x.e.kind === 'pick_concept') || (x.e.type === 'step_started' && AFTER_PICK.has(str(x.e.node) ?? ''))));
  const boundary = found < 0 ? events.length : found;
  const readyAt = new Map<string, number>();
  const firstRound: number[] = [];
  events.forEach(({ t, e }, i) => {
    const id = str(e.conceptId);
    if (e.type !== 'concept_ready' || !id || readyAt.has(id)) return;
    readyAt.set(id, t);
    if (continueIdx >= 0 && i > continueIdx && i < boundary) firstRound.push(t);
  });
  const sinceContinue = (t: number | undefined) => (t === undefined || continueT === null ? null : activeAt(t) - activeAt(continueT));

  const pickWaits = closed.filter((w) => w.kind === 'pick_concept');
  const finalStart = events.find((x) => x.e.type === 'step_started' && AFTER_PICK.has(str(x.e.node) ?? ''))?.t;
  // The pick that led on to the carousel or saving: the last answered picker wait before it (batch: no wait).
  const lastPick = finalStart === undefined ? undefined : pickWaits.filter((w) => w.to <= finalStart).at(-1);
  const pickT = record.mode === 'batch' ? finalStart : lastPick?.to;
  const ended = record.status === 'done';

  const stepDone = events.filter((x) => x.e.type === 'step_done');
  const polish = stepDone.filter((x) => x.e.node === 'polish');
  const nodes = new Map<string, RunMetrics['nodes'][number]>();
  for (const { e } of stepDone) {
    const node = str(e.node) ?? '?';
    const branch = str(e.branch);
    const key = `${node}|${branch ?? ''}`;
    const ms = typeof e.ms === 'number' ? e.ms : 0;
    const n = nodes.get(key) ?? { node, ...(branch ? { branch } : {}), count: 0, ms: 0, maxMs: 0 };
    n.count++; n.ms += ms; n.maxMs = Math.max(n.maxMs, ms);
    nodes.set(key, n);
  }

  const branches: BranchMetrics[] = (state?.concepts ?? []).map((c) => {
    const b = state?.branches?.[c.id];
    const firstStep = events.find((x) => x.e.type === 'step_started' && x.e.branch === c.id)?.t;
    const ready = readyAt.get(c.id);
    const saved = [...(input.rounds[c.id] ?? [])].sort((a, z) => a.round - z.round);
    return {
      conceptId: c.id, status: b?.status ?? 'missing', rounds: b?.rounds ?? 0, attempts: saved.length, fellBack: !!b?.fellBack,
      readyMs: sinceContinue(ready),
      draftMs: ready !== undefined && firstStep !== undefined ? activeAt(ready) - activeAt(firstStep) : null,
      checkErrors: saved.map(({ round, report }) => {
        const byCheck: Record<string, number> = {};
        for (const i of report.items) if (i.severity === 'error') byCheck[i.check] = (byCheck[i.check] ?? 0) + 1;
        return { round, errors: report.items.filter((i) => i.severity === 'error').length, warnings: report.items.filter((i) => i.severity === 'warning').length, byCheck };
      }),
      reviews: events.filter((x) => x.e.type === 'review_done' && x.e.branch === c.id).map(({ e }) => {
        const scores = (e.scores && typeof e.scores === 'object' ? e.scores : {}) as Record<string, number>;
        const values = Object.values(scores);
        return { round: Number(e.round ?? 0), passed: !!e.passed, scores, average: values.length ? round6(values.reduce((a, v) => a + v, 0) / values.length) : null };
      }),
    };
  });

  const byNode = new Map<string, RunMetrics['models']['byNode'][number]>();
  for (const x of trace.filter((t) => t.model !== 'code')) {
    const n = byNode.get(x.node) ?? { node: x.node, calls: 0, attempts: 0, retries: 0, timeouts: 0, repairs: 0, cachedCalls: 0, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, usd: 0, ms: 0, maxMs: 0 };
    const repair = x.attempt === 1 && x.user.includes(REPAIR);
    n.attempts++;
    if (x.attempt > 1) n.retries++;
    else if (repair) n.repairs++;
    else n.calls++;
    if (x.timeout || (x.error && TIMEOUT.test(x.error))) n.timeouts++;
    if (!x.error && x.cachedInputTokens > 0) n.cachedCalls++;
    n.inputTokens += x.inputTokens; n.cachedInputTokens += x.cachedInputTokens; n.outputTokens += x.outputTokens;
    n.usd = round6(n.usd + x.usd); n.ms += x.ms; n.maxMs = Math.max(n.maxMs, x.ms);
    byNode.set(x.node, n);
  }
  const pictures = Object.values(state?.branches ?? {}).flatMap((b) => (b.picture ? [b.picture] : []));
  const models = [...byNode.values()];
  const total = <K extends 'calls' | 'attempts' | 'retries' | 'timeouts' | 'repairs' | 'cachedCalls' | 'inputTokens' | 'cachedInputTokens' | 'outputTokens' | 'ms'>(k: K) => models.reduce((a, n) => a + n[k], 0);
  const modelUsd = round6(models.reduce((a, n) => a + n.usd, 0));
  const team = teamMetrics(state as (Partial<GraphState> & TeamParts) | null);

  return {
    version: 1, runId: record.runId, projectId: record.projectId, mode: record.mode, status: record.status,
    format: state?.input?.format ?? 'single', platform: state ? state.brief?.platform ?? state.input?.platform ?? PLATFORM_DEFAULT : null,
    startedAt: record.startedAt, updatedAt: record.updatedAt || new Date(tEnd).toISOString(),
    wallMs: tEnd - t0, activeMs: activeAt(tEnd),
    waits: closed.map((w) => ({ kind: w.kind, ms: w.to - w.from })),
    timings: {
      continueAtMs: continueT === null ? null : activeAt(continueT),
      firstConceptMs: sinceContinue(firstRound[0]), allConceptsMs: sinceContinue(firstRound.at(-1)),
      firstConceptFromStartMs: firstRound.length ? activeAt(firstRound[0]!) : null,
      allConceptsFromStartMs: firstRound.length ? activeAt(firstRound.at(-1)!) : null,
      conceptsShown: firstRound.length,
      pickWaitMs: lastPick ? lastPick.to - lastPick.from : null,
      afterPickMs: ended && pickT !== undefined ? activeAt(tEnd) - activeAt(pickT) : null,
      polishMs: polish.length ? polish.reduce((a, x) => a + (typeof x.e.ms === 'number' ? x.e.ms : 0), 0) : null,
    },
    nodes: [...nodes.values()],
    branches,
    models: {
      calls: total('calls'), attempts: total('attempts'), retries: total('retries'), timeouts: total('timeouts'), repairs: total('repairs'), cachedCalls: total('cachedCalls'),
      inputTokens: total('inputTokens'), cachedInputTokens: total('cachedInputTokens'), outputTokens: total('outputTokens'), usd: modelUsd, ms: total('ms'),
      byNode: models,
    },
    images: {
      made: pictures.filter((p) => p.assetId).length, failed: pictures.filter((p) => !p.assetId).length,
      usd: byNode.get('make_image')?.usd ?? 0,
    },
    // A run that failed or was cancelled lost the step it was in, an agent that asks the user pauses in the middle of
    // its step, and a run continued after a server stop may have paid a call twice: only the trace knows what was paid.
    costUsd: state?.costs && record.status === 'done' && !record.restarts ? round6(state.costs.reduce((a, c) => a + c.usd, 0)) : modelUsd,
    errors: state?.errors?.length ?? 0,
    ...(team ? { team } : {}),
  };
}

type TeamParts = {
  drafts?: Record<string, { conceptId: string; versions: { by: string }[]; draws: number; exchanges: number; refusedSubmits: number; wordsChanged: unknown[]; submitted: boolean; stopped: string; polish: { stopped: string } | null }>;
  talks?: Record<string, { messages: TeamMessage[] }>;
  messages?: TeamMessage[];
};
/** Two agents: how each draft went (plan phase 3). Undefined for a classic run. */
function teamMetrics(state: (Partial<GraphState> & TeamParts) | null): RunMetrics['team'] {
  if (!state?.drafts || !Object.keys(state.drafts).length) return undefined;
  const handover = state.messages?.length ?? 0;
  const drafts: DraftMetrics[] = Object.values(state.drafts).map((d) => ({
    conceptId: d.conceptId, draws: d.draws, edits: d.versions.filter((v) => v.by === 'edit').length, exchanges: d.exchanges,
    messages: Math.max(0, (state.talks?.[d.conceptId]?.messages.length ?? handover) - handover), wordsChanged: d.wordsChanged.length,
    refusedSubmits: d.refusedSubmits, submitted: d.submitted, stopped: d.stopped, polishStopped: d.polish?.stopped ?? null,
  }));
  return { drafts };
}

export async function readRunLog(store: Storage, projectId: string, runId: string): Promise<RunLogLine[]> {
  const buf = await store.readProjectFile(projectId, TIMELINE_FILE(runId));
  if (!buf) return [];
  return buf.toString('utf8').split('\n').filter((l) => l.trim()).flatMap((l) => {
    try { return [JSON.parse(l) as RunLogLine]; } catch { return []; }
  });
}

async function readRounds(store: Storage, projectId: string, conceptIds: string[]): Promise<MetricsInput['rounds']> {
  const out: MetricsInput['rounds'] = {};
  await Promise.all(conceptIds.map(async (id) => {
    const found = await Promise.all(Array.from({ length: MAX_ROUNDS_ON_DISK }, async (_, round) => {
      const buf = await store.readProjectFile(projectId, `concepts/${id}/rounds/${round}/checks.json`).catch(() => null);
      if (!buf) return null;
      try { return { round, report: JSON.parse(buf.toString('utf8')) as CheckReport }; } catch { return null; }
    }));
    out[id] = found.filter((x): x is { round: number; report: CheckReport } => !!x);
  }));
  return out;
}

/** Computes and writes runs/<runId>/metrics.json from what the run left on disk and its graph state. */
export async function writeRunMetrics(store: Storage, record: RunMetricsRecord, state: Partial<GraphState> | null): Promise<RunMetrics> {
  const [events, trace, rounds] = await Promise.all([
    readRunLog(store, record.projectId, record.runId),
    readTrace(store, record.projectId, record.runId),
    readRounds(store, record.projectId, (state?.concepts ?? []).map((c) => c.id)),
  ]);
  const metrics = RunMetricsSchema.parse(computeRunMetrics({ record, events, trace, state, rounds }));
  await store.writeProjectFile(record.projectId, METRICS_FILE(record.runId), JSON.stringify(metrics, null, 2));
  return metrics;
}

export async function readRunMetrics(store: Storage, projectId: string, runId: string): Promise<RunMetrics | null> {
  const buf = await store.readProjectFile(projectId, METRICS_FILE(runId));
  if (!buf) return null;
  const parsed = RunMetricsSchema.safeParse(JSON.parse(buf.toString('utf8')));
  return parsed.success ? parsed.data : null;
}
