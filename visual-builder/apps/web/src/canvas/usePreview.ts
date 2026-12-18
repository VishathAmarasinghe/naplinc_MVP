import { create } from 'zustand';
import { apply } from '@vb/ops';
import { validateBlockData } from '@vb/blocks';
import type { Design, Operation } from '@vb/schema';
import { useProject } from '../state/projectStore.ts';

type PreviewState = {
  previewDesign: Design | null;
  /** Ops previewed since the last commit or cancel, sent as one batch on commit. */
  pending: Operation[];
  /** Project and version the preview started from; a commit to anything else is dropped. */
  base: { projectId: string; version: number } | null;
  /** Set when a gesture in progress was cancelled from outside (page or project switch): its remaining previews and its commit do nothing. */
  blocked: boolean;
  preview(ops: Operation[]): void;
  /** Drops the preview. `untilCommit`: a gesture in progress keeps running (a slider still held), so ignore it until its release. */
  cancel(opts?: { untilCommit?: boolean }): void;
  commit(label?: string): Promise<void>;
};

/** Two ops that write the same thing: the later one replaces the earlier. */
function sameTarget(a: Operation, b: Operation): boolean {
  if (a.op === 'set' && b.op === 'set') return a.id === b.id && a.path === b.path;
  if (a.op === 'setToken' && b.op === 'setToken') return a.name === b.name;
  if (a.op === 'setBackground' && b.op === 'setBackground') return a.pageId === b.pageId;
  return false;
}

/** A `set` of the same node and path (or the same token or background) replaces the earlier one, so a long drag commits its last value only. */
function merge(pending: Operation[], next: Operation[]): Operation[] {
  const out = [...pending];
  for (const op of next) {
    const i = out.findIndex((o) => sameTarget(o, op));
    if (i >= 0) out.splice(i, 1);
    out.push(op);
  }
  return out;
}

const cleared = (): Pick<PreviewState, 'previewDesign' | 'pending' | 'base' | 'blocked'> => ({ previewDesign: null, pending: [], base: null, blocked: false });

export const usePreviewStore = create<PreviewState>()((set, get) => ({
  ...cleared(),

  preview(ops) {
    if (get().blocked) return;
    const { meta, design } = useProject.getState();
    if (!meta || !design) return;
    const base = get().base;
    // Ops are re-applied to the latest design each time: a commit landing mid-gesture does not lose this gesture's ops.
    const pending = merge(base?.projectId === meta.id ? get().pending : [], ops);
    const out = apply(design, pending, { author: 'user', validateBlock: validateBlockData });
    set({ previewDesign: out.design, pending, base: { projectId: meta.id, version: design.version } });
  },

  cancel(opts) {
    const inProgress = get().pending.length > 0;
    set({ ...cleared(), blocked: !!opts?.untilCommit && inProgress });
  },

  async commit(label) {
    const { pending, base, blocked } = get();
    const { meta } = useProject.getState();
    if (blocked || base === null || meta?.id !== base.projectId || pending.length === 0) {
      set(cleared());
      return;
    }
    set({ pending: [] }); // a gesture that starts now collects its own ops
    try {
      await useProject.getState().applyOps(pending, label);
    } finally {
      // Keep the preview on screen until the saved design arrives; a newer gesture keeps its own preview.
      const rest = get().pending;
      const design = useProject.getState().design;
      if (rest.length === 0 || !design) set(cleared());
      else set({ previewDesign: apply(design, rest, { author: 'user', validateBlock: validateBlockData }).design });
    }
  },
}));

/** Local preview while a slider or drag is in progress; the commit happens on release. */
export function usePreview() {
  const previewDesign = usePreviewStore((s) => s.previewDesign);
  const { preview, cancel, commit } = usePreviewStore.getState();
  return { previewDesign, preview, cancel, commit };
}
