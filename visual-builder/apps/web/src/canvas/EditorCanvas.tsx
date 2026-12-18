import { useCallback, useEffect, useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useProject } from '../state/projectStore.ts';
import { CanvasBridge, type Hit } from './bridge.ts';
import { CanvasView } from './CanvasView.tsx';
import { Overlay } from './Overlay.tsx';
import { selectOnClick, pathTo } from './selection.ts';
import { usePreviewStore } from './usePreview.ts';
import { useCanvasKeys, useSelection } from './useSelection.ts';

const nameOf = (design: ReturnType<typeof useProject.getState>['design'], id: string): string | undefined => {
  const n = design ? pathTo(design, id)?.at(-1) : undefined;
  return (n as { name?: string } | undefined)?.name;
};

/** The editable canvas: the page in its iframe, a pointer layer over it, and the selection overlay. */
export function EditorCanvas({ pageId }: { pageId: string }) {
  const projectId = useProject((s) => s.meta?.id);
  const [doc, setDoc] = useState<Document | null>(null);
  const [, setTick] = useState(0);
  const [hover, setHover] = useState<Hit | null>(null);
  const { selection, click, doubleClick } = useSelection(pageId);

  const onFrameReady = useCallback((d: Document) => {
    setDoc(d);
    setTick((t) => t + 1); // rects are read from the new document
  }, []);

  // A gesture in progress never carries over to another page or project.
  useEffect(() => {
    usePreviewStore.getState().cancel();
    setHover(null);
  }, [pageId, projectId]);

  useCanvasKeys();

  const overlay = useCallback(
    (scale: number) => <EditorLayer doc={doc} scale={scale} pageId={pageId} hover={hover} setHover={setHover} click={click} doubleClick={doubleClick} />,
    [doc, pageId, hover, click, doubleClick],
  );

  return (
    <div className="h-full w-full" onPointerDown={(e) => !(e.target as Element).closest('[data-testid="canvas-box"]') && useProject.getState().select(null)}>
      <CanvasView pageId={pageId} onFrameReady={onFrameReady} overlay={overlay} />
      <span hidden data-testid="selection">{selection ? `${selection.nodeId}${selection.itemId ? `/${selection.itemId}` : ''}` : ''}</span>
    </div>
  );
}

type LayerProps = {
  doc: Document | null;
  scale: number;
  pageId: string;
  hover: Hit | null;
  setHover: (h: Hit | null) => void;
  click: (h: Hit | null) => void;
  doubleClick: (h: Hit | null) => boolean;
};

function EditorLayer({ doc, scale, pageId, hover, setHover, click, doubleClick }: LayerProps) {
  const design = useProject((s) => s.design);
  const selection = useProject((s) => s.selection);
  const bridge = useMemo(() => (doc ? new CanvasBridge(doc, scale) : null), [doc, scale]);
  if (!bridge || !design) return null;

  const hitAt = (e: ReactPointerEvent | React.MouseEvent): Hit | null => {
    const r = e.currentTarget.getBoundingClientRect();
    const p = bridge.toPagePoint(e.clientX, e.clientY, r);
    return bridge.hitAt(p.x, p.y);
  };
  const hoverTarget = hover ? selectOnClick(design, pageId, hover, selection) : null;
  const sameAsSelection = hoverTarget && selection && hoverTarget.nodeId === selection.nodeId && hoverTarget.itemId === selection.itemId;
  const selRect = selection ? bridge.rectOf(selection.nodeId, selection.itemId) : null;
  const hoverRect = hoverTarget && !sameAsSelection ? bridge.rectOf(hoverTarget.nodeId, hoverTarget.itemId) : null;

  return (
    <>
      <div
        data-testid="canvas-layer"
        className="absolute inset-0"
        onPointerMove={(e) => setHover(hitAt(e))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => click(hitAt(e))}
        onDoubleClick={(e) => doubleClick(hitAt(e))}
      />
      <Overlay scale={scale} selection={selRect} hover={hoverRect} label={selection ? nameOf(design, selection.nodeId) : undefined} />
    </>
  );
}
