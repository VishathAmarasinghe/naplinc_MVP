import { findNode, isElement } from '@vb/ops';
import { useProject } from '../state/projectStore.ts';
import { StylePanel } from './StylePanel.tsx';
import { ThemePanel } from './ThemePanel.tsx';

/** Side column of the canvas: the controls for whatever is selected (the page when nothing is). */
export function Inspector() {
  const design = useProject((s) => s.design);
  const selection = useProject((s) => s.selection);
  const pageId = useProject((s) => s.currentPageId);
  if (!design || !pageId) return null;
  const hit = selection ? findNode(design, selection.nodeId) : null;
  const node = hit?.node;
  const isRoot = !!node && design.pages.some((p) => p.root.id === node.id);

  return (
    <aside aria-label="Inspector" className="w-64 shrink-0 space-y-6 overflow-y-auto border-l bg-background p-4">
      {node && !isRoot && !selection?.itemId && isElement(node) && <StylePanel nodeId={node.id} />}
      {(!node || isRoot) && (
        <>
          <p className="text-xs text-muted-foreground">Select a part of the page to change it.</p>
          <ThemePanel />
        </>
      )}
    </aside>
  );
}
