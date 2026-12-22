import { create } from 'zustand';
import type { Design, RunEvent } from '@vb/schema';
import { api, type RunRecord, type RunInterrupt } from '../api.ts';

/** `direction`: the concept's art direction in one line (vb4 P2.1). */
export type ReadyConcept = { id: string; idea: string; thumbnail: string; direction?: string };
/** Two agents: a draft's newest page while the designer still works on it. */
export type DraftingPage = { version: number; thumbnail: string; blocked: number };
/** Two agents: the picked draft while the designer polishes it; `finishing` after "Stop and keep this". */
export type Polishing = { branch: string; thumbnail: string; version: number | null; finishing: boolean };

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
  /** Which system makes the run's designs: 'team' (two agents), 'classic', or null while unknown. */
  engine: 'team' | 'classic' | null;
  /** Two agents: each draft's newest page while it is made, by concept id. */
  drafting: Record<string, DraftingPage>;
  polishing: Polishing | null;
  /** Two agents: the project's last run, broken off by a server stop; it can continue. */
  stopped: RunRecord | null;
  restore(projectId: string): Promise<void>;
  /** Re-reads the project's active run (a reload while a run is designing has no stream to follow). */
  refresh(): Promise<void>;
  onEvent(e: RunEvent): void;
  /** A card's answer was sent: the card goes away until the run stops again. */
  /** `change`: the words went back to the content agent with a comment; `more`: three more drafts. */
  answered(kind: RunInterrupt['kind'] | 'more' | 'change'): void;
  showPreview(conceptId: string): Promise<void>;
  closePreview(): void;
  /** Stops the run on the server and clears its cards. */
  cancel(): Promise<void>;
  /** "Stop and keep this": the designer stops polishing; the run saves the best version it has. */
  finishPolish(): Promise<void>;
  /** The stopped run will not continue: it is cancelled on the server. */
  discardStopped(): Promise<void>;
  /** The stopped run continues (chatStore streams it): it is the run the cards belong to now. */
  continued(runId: string): void;
};

const DONE = new Set(['done', 'failed', 'needs_text', 'cancelled', 'stopped']);
/** Steps only the generation graphs run: the run that just started before one of them is the graph's run. */
const GRAPH_STEPS = new Set(['ingest', 'brief', 'facts', 'pick_library', 'concepts', 'directions']);
/** Steps after which the picker shows its slots. */
const DESIGN_STEPS = new Set(['concepts', 'design', 'directions', 'draft']);
/** The cards of a run that ended. */
const cleared = (): Pick<GenerationState, 'interrupt' | 'designing' | 'ready' | 'preview' | 'drafting' | 'polishing'> => ({ interrupt: null, designing: false, ready: [], preview: null, drafting: {}, polishing: null });
let lastStarted: string | null = null;

export const useGeneration = create<GenerationState>((set, get) => ({
  projectId: null, runId: null, interrupt: null, ready: [], designing: false, preview: null, engine: null, drafting: {}, polishing: null, stopped: null,

  async restore(projectId) {
    set({ projectId, runId: null, ...cleared(), engine: null, stopped: null });
    await get().refresh();
  },

  async refresh() {
    const projectId = get().projectId;
    if (!projectId) return;
    let run: RunRecord | null;
    let stopped: RunRecord | null;
    try {
      ({ run, stopped = null } = await api.activeRun(projectId));
    } catch {
      return; // server unreachable: keep what is shown
    }
    if (get().projectId !== projectId) return;
    if (!run) {
      if (get().runId || get().designing || get().polishing) set({ runId: null, ...cleared() });
      set({ stopped });
      return;
    }
    const cards = run.interrupt?.kind === 'pick_concept' ? run.interrupt.data.concepts.filter((c) => c.thumbnail).map((c) => ({ id: c.id, idea: c.idea, thumbnail: c.thumbnail })) : get().ready;
    const engine = run.engine === 'team' ? 'team' : 'classic';
    // A reload while the picked draft is polished: the polish card, not an empty picker.
    if (run.status === 'running' && run.polishing) {
      const kept = get().polishing;
      set({ runId: run.runId, engine, stopped: null, interrupt: null, designing: false,
        polishing: kept?.branch === run.polishing ? kept : { branch: run.polishing, thumbnail: `/files/projects/${projectId}/concepts/${run.polishing}/render.png?v=${Date.now()}`, version: null, finishing: false } });
      return;
    }
    set({ runId: run.runId, engine, stopped: null, interrupt: run.interrupt ?? null, ready: cards, designing: run.status === 'running' });
  },

  onEvent(e) {
    switch (e.type) {
      case 'interrupt':
        set({ interrupt: { kind: e.kind, data: e.data } as RunInterrupt, designing: false, ...(e.kind === 'approve_copy' ? { engine: 'team' as const } : {}) });
        return;
      case 'agent_step':
        if (get().engine !== 'team') set({ engine: 'team' });
        return;
      case 'draft_updated': {
        const p = get().polishing;
        if (p?.branch === e.branch) set({ polishing: { ...p, thumbnail: e.thumbnail, version: e.version } });
        else set({ drafting: { ...get().drafting, [e.branch]: { version: e.version, thumbnail: e.thumbnail, blocked: e.blocked } } });
        return;
      }
      case 'polish_started': {
        const shown = get().ready.find((c) => c.id === e.branch)?.thumbnail ?? get().drafting[e.branch]?.thumbnail ?? '';
        // The pick is made: the picker does not come back between the polish and the save.
        set({ polishing: { branch: e.branch, thumbnail: shown, version: null, finishing: false }, designing: false, interrupt: null, ready: [], drafting: {} });
        return;
      }
      case 'polish_done':
        if (get().polishing?.branch === e.branch) set({ polishing: null });
        return;
      case 'concept_ready':
        if (!get().ready.some((c) => c.id === e.conceptId)) set({ ready: [...get().ready, { id: e.conceptId, idea: e.idea, thumbnail: e.thumbnail, ...(e.direction ? { direction: e.direction } : {}) }] });
        return;
      case 'step_started':
        if (GRAPH_STEPS.has(e.node) && !get().runId && lastStarted) set({ runId: lastStarted });
        if (DESIGN_STEPS.has(e.node) && !get().polishing) set({ designing: true });
        return;
      case 'run_status':
        // The chat's own run reports run_status too; a graph step or an 'interrupted' status names the generation run.
        if (e.status === 'running') lastStarted = e.runId;
        if (e.status === 'interrupted') set({ runId: e.runId });
        else if (DONE.has(e.status) && e.runId === get().runId) set({ ...cleared(), runId: null, ...(e.status === 'stopped' ? {} : { stopped: null }) });
        return;
      default:
    }
  },

  answered(kind) {
    set({
      interrupt: null, ...(kind === 'approve_brief' || kind === 'approve_copy' || kind === 'more' ? { designing: true } : {}),
      ...(kind === 'pick_concept' ? { preview: null } : {}), ...(kind === 'more' ? { drafting: {} } : {}),
    });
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
    set({ ...cleared(), runId: null });
  },

  async finishPolish() {
    const { runId, polishing } = get();
    if (!runId || !polishing || polishing.finishing) return;
    set({ polishing: { ...polishing, finishing: true } });
    try {
      await api.finishPolish(runId);
    } catch {
      // Already finished, or not polishing any more: the run's own events end the card.
      const p = get().polishing;
      if (p) set({ polishing: { ...p, finishing: false } });
    }
  },

  async discardStopped() {
    const stopped = get().stopped;
    if (!stopped) return;
    set({ stopped: null });
    await api.cancelRun(stopped.runId).catch(() => undefined);
  },

  continued(runId) {
    set({ runId, stopped: null, engine: 'team', ...cleared() });
  },
}));
