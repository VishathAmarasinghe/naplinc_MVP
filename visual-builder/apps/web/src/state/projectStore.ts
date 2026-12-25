import { create } from 'zustand';
import type { Asset, BrandKit, Design, Operation, OpResult, ProjectMeta } from '@vb/schema';
import { api } from '../api.ts';
import { lastSaved } from '../editor/api.ts';
import { settleGestures } from '../editor/gestures.ts';
import { allSaved, closeProject, edit, goTo, openProject, redo, select, selectGround, selectItem, takeNewest, undo, useEditor } from '../editor/store.ts';
import { stopTyping } from '../editor/typing.ts';

export type Selection = { nodeId: string; itemId?: string } | null;

export type ProjectState = {
  /** Until the first load is done: nothing is known yet, also not that no project is open. */
  starting: boolean;
  projects: ProjectMeta[];
  meta: ProjectMeta | null;
  design: Design | null;
  assets: Record<string, Asset>;
  brand: BrandKit | null;
  /** The one selected part; null when nothing, several parts or the page itself is selected. */
  selection: Selection;
  currentPageId: string | null;
  toast: string | null;
  /** Why the last batch was refused, until the next one is saved (shown inline by the Debug panel). */
  lastError: string | null;
};

export type ProjectActions = {
  init(): Promise<void>;
  refreshProjects(): Promise<void>;
  /** A new, empty single post, opened. */
  createProject(name: string): Promise<void>;
  /** A new single post with the template's sample words, opened. False when it could not be made. */
  startFromTemplate(slug: string, name: string): Promise<boolean>;
  load(id: string): Promise<void>;
  /** Closes the open project: the start page shows. */
  goHome(): Promise<void>;
  /** Opens what the address names (a reload, the browser's Back and Forward). */
  followAddress(): Promise<void>;
  /** Re-reads the open project after a change made elsewhere (the agent); waiting edits stay on top. */
  reloadDesign(): Promise<void>;
  /** An edit, shown at once. Resolves when it is saved; null when it was refused. */
  applyOps(ops: Operation[], label?: string): Promise<OpResult | null>;
  undo(): Promise<void>;
  redo(): Promise<void>;
  select(sel: Selection): void;
  setPage(id: string): void;
  showToast(message: string | null): void;
};

export const initialProjectState = (): ProjectState => ({
  starting: true, projects: [], meta: null, design: null, assets: {}, brand: null,
  selection: null, currentPageId: null, toast: null, lastError: null,
});

/** The open project stands in the address (`#/p/<id>`), so a reload keeps it and Back leads to the start page. */
const addressed = (): string | null => (typeof location === 'undefined' ? null : /^#\/p\/([a-z0-9-]{1,64})$/.exec(location.hash)?.[1] ?? null);
function setAddress(id: string | null) {
  if (typeof location === 'undefined' || addressed() === id) return;
  history.pushState(null, '', id ? `#/p/${id}` : location.pathname + location.search);
}
/** The newest wish to open or close a project; an older one that answers late is dropped. */
let opening = 0;
const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Half-done work is finished and everything is on the server; false when there is no connection. */
export async function settled(ms?: number): Promise<boolean> {
  settleGestures();
  stopTyping();
  return allSaved(ms);
}

/**
 * What the app outside the canvas knows of the open project. The editor store holds the design and saves the edits;
 * this store repeats its newest state and adds the list of projects, opening and closing.
 */
export const useProject = create<ProjectState & ProjectActions>()((set, get) => ({
  ...initialProjectState(),

  async init() {
    try {
      const [brand, projects] = await Promise.all([api.getBrand(), api.listProjects()]);
      set({ brand, projects });
      await get().followAddress();
    } catch (e) {
      set({ toast: `Could not reach the server: ${errorMessage(e)}` });
    } finally {
      set({ starting: false });
    }
  },

  async refreshProjects() {
    set({ projects: await api.listProjects() });
  },

  async createProject(name) {
    try {
      const meta = await api.createProject({ name, format: 'single' });
      await get().refreshProjects();
      await get().load(meta.id);
    } catch (e) {
      set({ toast: errorMessage(e) });
    }
  },

  async startFromTemplate(slug, name) {
    try {
      const meta = await api.startFromTemplate(slug, name);
      await get().refreshProjects();
      await get().load(meta.id);
      return true;
    } catch (e) {
      set({ toast: errorMessage(e) });
      return false;
    }
  },

  async load(id) {
    const mine = ++opening;
    try {
      await settled(3000); // what is not saved by then waits in this browser until the project is opened again
      const bundle = await api.getProject(id);
      const { brand } = get();
      if (mine !== opening || !brand) return;
      if (await openProject(bundle, brand, () => mine === opening)) setAddress(id);
    } catch (e) {
      if (mine !== opening) return;
      set({ toast: errorMessage(e) });
      setAddress(get().meta?.id ?? null);
    }
  },

  async goHome() {
    const mine = ++opening;
    await settled(3000);
    if (mine !== opening) return;
    closeProject();
    set({ meta: null, design: null, assets: {}, selection: null, currentPageId: null, lastError: null });
    setAddress(null);
  },

  async followAddress() {
    const id = addressed();
    if (id === (get().meta?.id ?? null)) { opening++; return; }
    await (id ? get().load(id) : get().goHome());
  },

  reloadDesign: takeNewest,

  async applyOps(ops, label) {
    set({ lastError: null });
    const id = get().meta?.id;
    if (!edit(ops, label ? { label } : {})) return null;
    const saved = await allSaved();
    if (get().meta?.id !== id || get().lastError) return null;
    // Without a connection the edit stands on the screen and waits in the queue.
    return (saved && lastSaved()) || { version: get().design?.version ?? 0, applied: ops, skipped: [], entryId: null };
  },

  async undo() { settleGestures(); stopTyping(); undo(); await allSaved(); },
  async redo() { settleGestures(); stopTyping(); redo(); await allSaved(); },

  select(sel) {
    const root = get().design?.pages.some((p) => p.root.id === sel?.nodeId);
    if (sel && root) selectGround();
    else if (sel?.itemId) selectItem(sel.nodeId, sel.itemId);
    else select(sel?.nodeId ?? null);
  },

  setPage: (id) => goTo(id),

  showToast(message) {
    set({ toast: message });
  },
}));

useEditor.subscribe((now, was) => {
  if (now.notice && now.notice !== was.notice) useProject.setState({ toast: now.notice.text, lastError: now.notice.text });
  if (!now.loaded || !now.view) return;
  const { selection: old } = useProject.getState();
  const same = old?.nodeId === (now.selection ?? undefined) && old?.itemId === (now.item ?? undefined);
  useProject.setState({
    design: now.view.design, meta: now.view.meta, assets: now.loaded.assets, currentPageId: now.pageId,
    ...(same ? {} : { selection: now.selection ? { nodeId: now.selection, ...(now.item ? { itemId: now.item } : {}) } : null }),
  });
});
