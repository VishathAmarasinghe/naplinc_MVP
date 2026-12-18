import { useEffect } from 'react';
import { findNode } from '@vb/ops';
import type { BlockNode, Design } from '@vb/schema';
import { canRemove, listOfItem } from '../panels/blockOps.ts';
import { useProject } from '../state/projectStore.ts';
import { arrowMove } from './reorder.ts';
import { selectOnClick, selectOnDoubleClick, selectParent, type Hit, type Selection } from './selection.ts';

/** True when typing goes to a field of the app, not to the canvas. */
export function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.closest('[role="dialog"],[role="listbox"],[role="menu"]') !== null;
}

export const isPageRoot = (design: Design, sel: Selection) => sel !== null && !sel.itemId && design.pages.some((p) => p.root.id === sel.nodeId);

export function deleteSelection(): void {
  const { design, selection, applyOps, select } = useProject.getState();
  if (!design || !selection || isPageRoot(design, selection)) return;
  if (selection.itemId) {
    // A block item is removed from its list, within the list's minimum.
    const block = findNode(design, selection.nodeId)?.node as BlockNode | undefined;
    const at = block ? listOfItem(block, selection.itemId) : null;
    if (!block || !at || !canRemove(block, at.path)) return;
    select({ nodeId: selection.nodeId });
    void applyOps([{ op: 'blockItem', id: block.id, path: at.path, action: 'remove', itemId: selection.itemId }], 'Remove item');
    return;
  }
  select(null);
  void applyOps([{ op: 'delete', id: selection.nodeId }], 'Delete');
}

export function goToParent(): void {
  const { design, selection, select } = useProject.getState();
  if (design) select(selectParent(design, selection));
}

/** Click and double-click rules on the current page; the double-click result tells the caller whether text editing should start. */
export function useSelection(pageId: string) {
  const design = useProject((s) => s.design);
  const selection = useProject((s) => s.selection);
  const select = useProject((s) => s.select);

  return {
    selection,
    click(hit: Hit | null) {
      if (!design) return;
      select(hit ? selectOnClick(design, pageId, hit, selection) : null);
    },
    /** Returns true when the double-click landed on the already selected part (text editing starts). */
    doubleClick(hit: Hit | null): boolean {
      if (!design || !hit) return false;
      const next = selectOnDoubleClick(design, pageId, hit, selection);
      const same = next !== null && selection !== null && next.nodeId === selection.nodeId && next.itemId === selection.itemId && next.nodeId === hit.nodeId && !hit.itemId;
      select(next);
      return same;
    },
  };
}

const ARROWS: Record<string, 'prev' | 'next'> = { ArrowUp: 'prev', ArrowLeft: 'prev', ArrowDown: 'next', ArrowRight: 'next' };

/** Escape, Delete, arrow-key reorder and undo/redo while the canvas has the keyboard. Text editing handles its own keys. */
export function useCanvasKeys(cancelGesture?: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const mod = e.metaKey || e.ctrlKey;
      const s = useProject.getState();
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        void (e.shiftKey ? s.redo() : s.undo());
      } else if (e.key === 'Escape') {
        cancelGesture?.();
        s.select(null);
      } else if (ARROWS[e.key] && s.design && s.selection && !s.selection.itemId) {
        const op = arrowMove(s.design, s.selection.nodeId, ARROWS[e.key]!);
        e.preventDefault();
        if (op) void s.applyOps([op], 'Reorder');
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && s.selection) {
        e.preventDefault();
        deleteSelection();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cancelGesture]);
}
