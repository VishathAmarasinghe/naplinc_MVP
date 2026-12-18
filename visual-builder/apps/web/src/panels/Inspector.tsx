import { allocId, findNode, isElement } from '@vb/ops';
import type { Asset, ImageNode } from '@vb/schema';
import { useProject } from '../state/projectStore.ts';
import { BackgroundPanel } from './BackgroundPanel.tsx';
import { BlockPanel } from './BlockPanel.tsx';
import { BoxPanel } from './BoxPanel.tsx';
import { IconPicker } from './IconPicker.tsx';
import { PanelTitle } from './controls.tsx';
import { ImagePanel } from './ImagePanel.tsx';
import { StylePanel } from './StylePanel.tsx';
import { ThemePanel } from './ThemePanel.tsx';
import { UploadButton } from './UploadButton.tsx';

/** Inserts an uploaded image after the selected part (or at the end of the page) and selects it. */
function addImage(asset: Asset) {
  const { design, selection, currentPageId, applyOps, select } = useProject.getState();
  const page = design?.pages.find((p) => p.id === currentPageId);
  if (!design || !page) return;
  const id = allocId(structuredClone(design), 'n');
  const node: ImageNode = { id, type: 'image', name: 'Image', asset: asset.id, frame: { w: 952, h: 600, shape: 'rounded' }, focus: { x: 0.5, y: 0.5 }, zoom: 1 };
  const hit = selection && !selection.itemId ? findNode(design, selection.nodeId) : null;
  const after = hit && hit.parent && hit.page.id === page.id && !(hit.node as { position?: unknown }).position ? { parentId: hit.parent.id, afterId: hit.node.id } : { parentId: page.root.id, afterId: undefined };
  void applyOps([{ op: 'insert', parentId: after.parentId, ...(after.afterId ? { afterId: after.afterId } : {}), node }], 'Add image').then((r) => r && select({ nodeId: id }));
}

/** Side column of the canvas: the controls for whatever is selected (the page when nothing is). */
export function Inspector() {
  const design = useProject((s) => s.design);
  const selection = useProject((s) => s.selection);
  const pageId = useProject((s) => s.currentPageId);
  if (!design || !pageId) return null;
  const node = selection ? findNode(design, selection.nodeId)?.node : undefined;
  const isRoot = !!node && design.pages.some((p) => p.root.id === node.id);
  const type = (node as { type?: string } | undefined)?.type;

  return (
    <aside aria-label="Inspector" className="w-64 shrink-0 space-y-6 overflow-y-auto border-l bg-background p-4">
      <UploadButton label="Add image" variant="secondary" onUploaded={addImage} />
      {node && !isRoot && !selection?.itemId && isElement(node) && <StylePanel nodeId={node.id} />}
      {node && !selection?.itemId && isElement(node) && <BoxPanel nodeId={node.id} isRoot={isRoot} />}
      {node && type === 'image' && <ImagePanel nodeId={node.id} />}
      {node && type === 'block' && <BlockPanel nodeId={node.id} itemId={selection?.itemId} />}
      {node && type === 'icon' && (
        <section aria-label="Icon" className="space-y-2">
          <PanelTitle>Icon</PanelTitle>
          <IconPicker
            label="Icon"
            value={(node as { icon: string }).icon}
            onPick={(name) => void useProject.getState().applyOps([{ op: 'set', id: node.id, path: 'icon', value: name }], 'Icon')}
          />
        </section>
      )}
      {(!node || isRoot) && (
        <>
          <BackgroundPanel pageId={pageId} />
          <ThemePanel />
        </>
      )}
    </aside>
  );
}
