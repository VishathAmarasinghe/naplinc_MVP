import { create } from 'zustand';
import type { Asset, BrandKit, Design, Operation, OpResult, ProjectMeta, SkippedOp } from '@vb/schema';
import { findNode } from '@vb/ops';
import { api, ApiError } from '../api.ts';

export type Selection = { nodeId: string; itemId?: string } | null;

export type ProjectState = {
  projects: ProjectMeta[];
  meta: ProjectMeta | null;
  design: Design | null;
  assets: Record<string, Asset>;
  brand: BrandKit | null;
  selection: Selection;
  currentPageId: string | null;
  lastResult: OpResult | null;
  toast: string | null;
  /** Why the last batch was refused, until the next one is saved (shown inline by the Debug panel). */
  lastError: string | null;
};

export type ProjectActions = {
  init(): Promise<void>;
  refreshProjects(): Promise<void>;
  createProject(name: string, format: 'single' | 'carousel'): Promise<void>;
  load(id: string): Promise<void>;
  /** Re-reads the open project after a change made elsewhere (the agent); keeps the page and the selection when they still exist. */
  reloadDesign(): Promise<void>;
  applyOps(ops: Operation[], label?: string): Promise<OpResult | null>;
  undo(): Promise<void>;
  redo(): Promise<void>;
  select(sel: Selection): void;
  setPage(id: string): void;
  showToast(message: string | null): void;
};

export const STALE_TOAST = 'The design changed elsewhere; reloaded the latest version';
const LAST_PROJECT_KEY = 'vb.projectId';

export const initialProjectState = (): ProjectState => ({
  projects: [], meta: null, design: null, assets: {}, brand: null,
  selection: null, currentPageId: null, lastResult: null, toast: null, lastError: null,
});

const storage = (): Storage | null => (typeof localStorage === 'undefined' ? null : localStorage);
const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

let opsQueue: Promise<unknown> = Promise.resolve();

export const useProject = create<ProjectState & ProjectActions>()((set, get) => {
  async function sendOps(ops: Operation[], label: string | undefined, projectId: string | undefined): Promise<OpResult | null> {
    const { meta, design } = get();
    if (!meta || !design || meta.id !== projectId) return null; // the project changed while this batch waited
    try {
      const res = await api.applyOps(meta.id, { baseVersion: design.version, author: 'user', ops, ...(label ? { label } : {}) });
      if (get().meta?.id !== meta.id) return null; // switched project while it was saving
      const { design: saved, ...result } = res;
      const cur = get().meta!;
      const nextMeta = result.entryId === null ? cur : { ...cur, head: result.version, latest: result.version, undo: [...cur.undo, cur.head], redo: [] };
      set({ design: saved, lastResult: result, meta: nextMeta, lastError: null });
      return result;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        const latest = (e.body as { latest?: Design }).latest ?? null;
        set({ design: latest ?? get().design, toast: STALE_TOAST, lastError: STALE_TOAST });
        try {
          const fresh = await api.getProject(meta.id);
          set({ meta: fresh.meta, design: fresh.design, assets: fresh.assets });
        } catch {
          // Keep the design from the 409 body.
        }
      } else if (e instanceof ApiError && e.status === 400) {
        const skipped = (e.body as { skipped?: SkippedOp[] }).skipped;
        const message = skipped?.[0]?.message ?? e.message;
        set({ toast: message, lastError: message });
      } else {
        set({ toast: errorMessage(e), lastError: errorMessage(e) });
      }
      return null;
    }
  }

  return {
  ...initialProjectState(),

  async init() {
    try {
      const [brand, projects] = await Promise.all([api.getBrand(), api.listProjects()]);
      set({ brand, projects });
      const last = storage()?.getItem(LAST_PROJECT_KEY);
      if (last && projects.some((p) => p.id === last)) await get().load(last);
    } catch (e) {
      set({ toast: `Could not reach the server: ${errorMessage(e)}` });
    }
  },

  async refreshProjects() {
    set({ projects: await api.listProjects() });
  },

  async createProject(name, format) {
    try {
      const meta = await api.createProject({ name, format });
      await get().refreshProjects();
      await get().load(meta.id);
    } catch (e) {
      set({ toast: errorMessage(e) });
    }
  },

  async load(id) {
    try {
      const { meta, design, assets } = await api.getProject(id);
      set({ meta, design, assets, selection: null, lastResult: null, currentPageId: design.pages[0]?.id ?? null });
      storage()?.setItem(LAST_PROJECT_KEY, id);
    } catch (e) {
      set({ toast: errorMessage(e) });
    }
  },

  async reloadDesign() {
    const id = get().meta?.id;
    if (!id) return;
    try {
      const { meta, design, assets } = await api.getProject(id);
      if (get().meta?.id !== id) return;
      const { currentPageId, selection } = get();
      set({
        meta, design, assets,
        currentPageId: design.pages.some((pg) => pg.id === currentPageId) ? currentPageId : design.pages[0]?.id ?? null,
        selection: selection && findNode(design, selection.nodeId) ? selection : null,
      });
    } catch (e) {
      set({ toast: errorMessage(e) });
    }
  },

  applyOps(ops, label) {
    // One batch at a time: each is sent on the version the previous one produced, never two on the same base.
    const projectId = get().meta?.id;
    const run = opsQueue.then(() => sendOps(ops, label, projectId));
    opsQueue = run.catch(() => null);
    return run;
  },

  async undo() {
    await step(get, set, 'undo');
  },

  async redo() {
    await step(get, set, 'redo');
  },

  select(sel) {
    set({ selection: sel });
  },

  setPage(id) {
    set({ currentPageId: id, selection: null });
  },

  showToast(message) {
    set({ toast: message });
  },
};
});

async function step(
  get: () => ProjectState & ProjectActions,
  set: (s: Partial<ProjectState>) => void,
  action: 'undo' | 'redo',
): Promise<void> {
  const { meta } = get();
  if (!meta) return;
  try {
    const r = await api[action](meta.id);
    const pageStillThere = r.design.pages.some((p) => p.id === get().currentPageId);
    set({ meta: r.meta, design: r.design, selection: null, ...(pageStillThere ? {} : { currentPageId: r.design.pages[0]?.id ?? null }) });
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) return; // nothing to undo or redo
    set({ toast: errorMessage(e) });
  }
}
