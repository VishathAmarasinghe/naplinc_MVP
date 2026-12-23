import type { Operation, RunEvent, SkippedOp } from '@vb/schema';
import { emptyWork, inLanes, reduceWork, type AgentWork } from './agentWork.ts';
import { stepLabel } from './stepLabels.ts';

export type Step = { node: string; branch?: string; label: string; done: boolean; notes: string[] };
/** polishFrom: index in applied where the ops the agent made while polishing after a design review begin. */
export type Change = { entryId: string | null; version: number; applied: Operation[]; skipped: SkippedOp[]; polishFrom: number | null };
export type DesignReview = Extract<RunEvent, { type: 'design_review' }>;
/** Where a step or an agents' lane first appeared in the answer, so the chat shows them in the order they happened. */
export type TimelineEntry = { kind: 'step'; index: number } | { kind: 'lane'; key: string };
/** One assistant answer, built from the run's events. `work`: what the two agents did (empty for the classic steps). */
export type AssistantTurn = {
  runId: string | null; text: string; notes: string[]; steps: Step[]; changes: Change[]; reviews: DesignReview[];
  error: string | null; costUsd: number | null; running: boolean; work: AgentWork; timeline: TimelineEntry[];
};

export const newTurn = (runId: string | null = null): AssistantTurn => ({
  runId, text: '', notes: [], steps: [], changes: [], reviews: [], error: null, costUsd: null, running: true, work: emptyWork(), timeline: [],
});

export function reduceRun(turn: AssistantTurn, e: RunEvent): AssistantTurn {
  const work = reduceWork(turn.work, e);
  const known = new Set(turn.work.lanes.map((l) => l.key));
  const opened = work.lanes.filter((l) => !known.has(l.key)).map((l): TimelineEntry => ({ kind: 'lane', key: l.key }));
  const t = work === turn.work ? turn : { ...turn, work, timeline: opened.length ? [...(turn.timeline ?? []), ...opened] : turn.timeline ?? [] };
  switch (e.type) {
    case 'run_status':
      return { ...t, runId: e.runId, running: e.status === 'running' ? t.running : false };
    case 'step_started':
      // The agents' tool steps show in their lanes (AgentWork), not in the step list.
      if (inLanes(e.node, t.work)) return t;
      return {
        ...t, steps: [...t.steps, { node: e.node, branch: e.branch, label: stepLabel(e), done: false, notes: [] }],
        timeline: [...(t.timeline ?? []), { kind: 'step', index: t.steps.length }],
      };
    case 'step_done': {
      // The latest open step of that node (and branch) is the one that finished.
      let i = t.steps.length - 1;
      while (i >= 0 && !(t.steps[i]!.done === false && t.steps[i]!.node === e.node && t.steps[i]!.branch === e.branch)) i--;
      if (i < 0) return t;
      return { ...t, steps: t.steps.map((s, j) => (j === i ? { ...s, done: true } : s)) };
    }
    case 'agent_note': {
      if (!t.steps.length) return { ...t, notes: [...t.notes, e.text] };
      const last = t.steps.length - 1;
      return { ...t, steps: t.steps.map((s, j) => (j === last ? { ...s, notes: [...s.notes, e.text] } : s)) };
    }
    case 'message_delta':
      return { ...t, text: t.text + e.text };
    case 'ops_applied': {
      if (e.author !== 'agent') return t;
      const r = e.result as { version: number; applied: Operation[]; skipped: SkippedOp[]; entryId: string | null };
      if (!r.applied.length && !r.skipped.length) return t;
      return { ...t, changes: [...t.changes, { entryId: r.entryId, version: r.version, applied: r.applied, skipped: r.skipped, polishFrom: e.polishFrom ?? null }] };
    }
    case 'design_review':
      return { ...t, reviews: [...t.reviews, e] };
    case 'cost_update':
      return { ...t, costUsd: e.totalUsd };
    case 'error':
      return { ...t, error: e.error.message };
    case 'done':
      return { ...t, running: false, steps: t.steps.map((s) => ({ ...s, done: true })) };
    default:
      return t;
  }
}

/** The card's one line about the design review: null when no review ran. */
export function reviewLine(reviews: DesignReview[]): string | null {
  const last = reviews.at(-1);
  if (!last) return null;
  const needs = last.findings.filter((f) => f.needsUser).length;
  const tail = needs ? ` · ${needs} need${needs === 1 ? 's' : ''} you` : '';
  if (last.passed) return (reviews.length > 1 ? 'Design review: passed after polish' : 'Design review: passed') + tail;
  const open = last.findings.filter((f) => f.priority !== 'P2' && !f.needsUser).length;
  return (open ? `Design review: ${open} issue${open === 1 ? '' : 's'} open` : 'Design review: not passed') + tail;
}
