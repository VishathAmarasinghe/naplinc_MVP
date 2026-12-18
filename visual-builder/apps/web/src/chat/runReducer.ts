import type { Operation, RunEvent, SkippedOp } from '@vb/schema';
import { stepLabel } from './stepLabels.ts';

export type Step = { node: string; branch?: string; label: string; done: boolean; notes: string[] };
export type Change = { entryId: string | null; version: number; applied: Operation[]; skipped: SkippedOp[] };
/** One assistant answer, built from the run's events. */
export type AssistantTurn = {
  runId: string | null; text: string; notes: string[]; steps: Step[]; changes: Change[];
  error: string | null; costUsd: number | null; running: boolean;
};

export const newTurn = (runId: string | null = null): AssistantTurn => ({
  runId, text: '', notes: [], steps: [], changes: [], error: null, costUsd: null, running: true,
});

export function reduceRun(t: AssistantTurn, e: RunEvent): AssistantTurn {
  switch (e.type) {
    case 'run_status':
      return { ...t, runId: e.runId, running: e.status === 'running' ? t.running : false };
    case 'step_started':
      return { ...t, steps: [...t.steps, { node: e.node, branch: e.branch, label: stepLabel(e), done: false, notes: [] }] };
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
      return { ...t, changes: [...t.changes, { entryId: r.entryId, version: r.version, applied: r.applied, skipped: r.skipped }] };
    }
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
