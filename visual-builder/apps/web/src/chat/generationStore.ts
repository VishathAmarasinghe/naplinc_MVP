import { create } from 'zustand';
import type { Design, RunEvent } from '@vb/schema';
import { api, type RunRecord, type RunInterrupt } from '../api.ts';

/** `direction`: the concept's art direction in one line (vb4 P2.1). */
export type ReadyConcept = { id: string; idea: string; thumbnail: string; direction?: string };

type GenerationState = {
  projectId: string | null;
  /** The generation run the cards belong to. */
  runId: string | null;
  /** What the run waits on; null while it works or when there is no run. */
  interrupt: RunInterrupt | null;
  /** Concepts announced by concept_ready, in arrival order (the picker fills its slots from these while branches run). */
  ready: ReadyConcept[];
  /** True between approving the brief and the end of the concepts (the picker shows empty slots). */
  designing: boolean;
  /** The concept shown read-only on the canvas; its hash goes back with "Use this" so exactly this design is saved. */
  preview: { conceptId: string; design: Design; designHash: string | null } | null;
  restore(projectId: string): Promise<void>;
  /** Re-reads the project's active run (a reload while a run is designing has no stream to follow). */
  refresh(): Promise<void>;
  onEvent(e: RunEvent): void;
  /** A card's answer was sent: the card goes away until the run stops again. */
  answered(kind: RunInterrupt['kind'] | 'more'): void;
  showPreview(conceptId: string): Promise<void>;
  closePreview(): void;
  /** Stops the run on the server and clears its cards. */
  cancel(): Promise<void>;
};

const DONE = new Set(['done', 'failed', 'needs_text', 'cancelled', 'stopped']);
/** Steps only the generation graph runs: the run that just started before one of them is the graph's run. */
const GRAPH_STEPS = new Set(['ingest', 'brief', 'facts', 'pick_library', 'concepts']);
let lastStarted: string | null = null;

export const useGeneration = create<GenerationState>((set, get) => ({
  projectId: null, runId: null, interrupt: null, ready: [], designing: false, preview: null,

  async restore(projectId) {
    set({ projectId, runId: null, interrupt: null, ready: [], designing: false, preview: null });
    await get().refresh();
  },

  async refresh() {
    const projectId = get().projectId;
    if (!projectId) return;
    let run: RunRecord | null;
    try {
      ({ run } = await api.activeRun(projectId));
    } catch {
      return; // server unreachable: keep what is shown
    }
    if (get().projectId !== projectId) return;
    if (!run) {
      if (get().runId || get().designing) set({ runId: null, interrupt: null, ready: [], designing: false, preview: null });
      return;
    }
    const cards = run.interrupt?.kind === 'pick_concept' ? run.interrupt.data.concepts.filter((c) => c.thumbnail).map((c) => ({ id: c.id, idea: c.idea, thumbnail: c.thumbnail })) : get().ready;
    set({ runId: run.runId, interrupt: run.interrupt ?? null, ready: cards, designing: run.status === 'running' });
  },

  onEvent(e) {
    switch (e.type) {
      case 'interrupt':
        set({ interrupt: { kind: e.kind, data: e.data } as RunInterrupt, designing: false });
        return;
      case 'concept_ready':
        if (!get().ready.some((c) => c.id === e.conceptId)) set({ ready: [...get().ready, { id: e.conceptId, idea: e.idea, thumbnail: e.thumbnail, ...(e.direction ? { direction: e.direction } : {}) }] });
        return;
      case 'step_started':
        if (GRAPH_STEPS.has(e.node) && !get().runId && lastStarted) set({ runId: lastStarted });
        if (e.node === 'concepts' || e.node === 'design') set({ designing: true });
        return;
      case 'run_status':
        // The chat's own run reports run_status too; a graph step or an 'interrupted' status names the generation run.
        if (e.status === 'running') lastStarted = e.runId;
        if (e.status === 'interrupted') set({ runId: e.runId });
        else if (DONE.has(e.status) && e.runId === get().runId) set({ interrupt: null, designing: false, ready: [], preview: null, runId: null });
        return;
      default:
    }
  },

  answered(kind) {
    set({ interrupt: null, ...(kind === 'approve_brief' || kind === 'more' ? { designing: true } : {}), ...(kind === 'pick_concept' ? { preview: null } : {}) });
  },

  async showPreview(conceptId) {
    const projectId = get().projectId;
    if (!projectId) return;
    const r = await api.conceptPreview(projectId, conceptId);
    if (r.design && get().projectId === projectId) set({ preview: { conceptId, design: r.design, designHash: r.designHash } });
  },

  closePreview() { set({ preview: null }); },
  async cancel() {
    const runId = get().runId;
    if (!runId) return;
    await api.cancelRun(runId).catch(() => undefined);
    set({ interrupt: null, designing: false, ready: [], preview: null, runId: null });
  },
}));
