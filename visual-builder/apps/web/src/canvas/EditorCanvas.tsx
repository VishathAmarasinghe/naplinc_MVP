import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLiveChecks } from '../checks/useLiveChecks.ts';
import { findNode, isElement } from '@vb/ops';
import type { Design } from '@vb/schema';
import { useProject } from '../state/projectStore.ts';
import { CanvasBridge, type Hit } from './bridge.ts';
import { useCanvasStore } from './canvasStore.ts';
import { CanvasView } from './CanvasView.tsx';
import { useGestures } from './drag.ts';
import { Overlay } from './Overlay.tsx';
import { selectOnClick, pathTo } from './selection.ts';
import { TextEditBar } from './TextEditBar.tsx';
import { commitText, startTextEdit } from './textEdit.ts';
import { usePreviewStore } from './usePreview.ts';
import { useCanvasKeys, useSelection } from './useSelection.ts';

const nameOf = (design: Design, id: string): string | undefined => (pathTo(design, id)?.at(-1) as { name?: string } | undefined)?.name;

/** An element node with text runs (a headline, paragraph or label). */
export function isTextNode(design: Design, id: string): boolean {
  const n = findNode(design, id)?.node;
  return !!n && isElement(n) && Array.isArray(n.runs);
}

type Editing = { nodeId: string; doc: Document; stop: () => void };

/** The editable canvas: the page in its iframe, a pointer layer over it, the selection overlay and inline text editing. */
export function EditorCanvas({ pageId }: { pageId: string }) {
  const projectId = useProject((s) => s.meta?.id);
  const selection = useProject((s) => s.selection);
  const [doc, setDoc] = useState<Document | null>(null);
  const [, setTick] = useState(0);
  const [hover, setHover] = useState<Hit | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [nonce, setNonce] = useState(0);
  const editingRef = useRef(editing);
  editingRef.current = editing;
  const { click, doubleClick } = useSelection(pageId);
  const gestures = useGestures();
  const cancelGesture = gestures.cancel;
  useLiveChecks(pageId, doc);

  const onFrameReady = useCallback((d: Document) => {
    setDoc(d);
    setTick((t) => t + 1); // rects are read from the new document
  }, []);

  // A redraw replaces the edited element: editing cannot continue in the old document.
  useEffect(() => {
    const e = editingRef.current;
    if (e && e.doc !== doc) e.stop();
  }, [doc]);

  // A gesture in progress never carries over to another page or project.
  useEffect(() => {
    cancelGesture();
    usePreviewStore.getState().cancel({ untilCommit: true }); // a slider may still be held
    editingRef.current?.stop();
    setHover(null);
  }, [pageId, projectId, cancelGesture]);

  useCanvasKeys(cancelGesture);

  // Reposition mode belongs to the selected image only.
  useEffect(() => {
    const crop = useCanvasStore.getState().cropNodeId;
    if (crop && (selection?.nodeId !== crop || selection.itemId)) useCanvasStore.getState().setCropNode(null);
  }, [selection]);

  const startEditing = useCallback((bridge: CanvasBridge, nodeId: string, at: { x: number; y: number }) => {
    editingRef.current?.stop();
    const stop = startTextEdit(
      bridge,
      nodeId,
      (runs) => {
        setEditing(null);
        void commitText(nodeId, runs);
      },
      () => {
        setEditing(null);
        setNonce((n) => n + 1); // redraw to drop the unsaved typing
      },
      at,
    );
    setEditing({ nodeId, doc: bridge.doc, stop });
  }, []);

  const overlay = useCallback(
    (scale: number) => (
      <EditorLayer
        doc={doc} scale={scale} pageId={pageId} hover={hover} setHover={setHover}
        click={click} doubleClick={doubleClick} editing={editing} startEditing={startEditing} gestures={gestures}
      />
    ),
    [doc, pageId, hover, click, doubleClick, editing, startEditing, gestures],
  );

  return (
    <div className="h-full w-full" onPointerDown={(e) => !(e.target as Element).closest('[data-testid="canvas-box"]') && useProject.getState().select(null)}>
      <CanvasView pageId={pageId} onFrameReady={onFrameReady} overlay={overlay} nonce={nonce} />
      <span hidden data-testid="selection">{selection ? `${selection.nodeId}${selection.itemId ? `/${selection.itemId}` : ''}` : ''}</span>
      <span hidden data-testid="editing">{editing?.nodeId ?? ''}</span>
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
  editing: Editing | null;
  startEditing: (bridge: CanvasBridge, nodeId: string, at: { x: number; y: number }) => void;
  gestures: ReturnType<typeof useGestures>;
};

function EditorLayer({ doc, scale, pageId, hover, setHover, click, doubleClick, editing, startEditing, gestures }: LayerProps) {
  const design = useProject((s) => s.design);
  const selection = useProject((s) => s.selection);
  const cropping = useCanvasStore((s) => s.cropNodeId);
  const bridge = useMemo(() => (doc ? new CanvasBridge(doc, scale) : null), [doc, scale]);
  useEffect(() => {
    useCanvasStore.getState().setBridge(bridge);
  }, [bridge]);
  useEffect(() => () => useCanvasStore.getState().setBridge(null), []);
  if (!bridge || !design) return null;

  const pointOf = (e: ReactPointerEvent | React.MouseEvent) => bridge.toPagePoint(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
  const hitAt = (e: ReactPointerEvent | React.MouseEvent): Hit | null => {
    const p = pointOf(e);
    return bridge.hitAt(p.x, p.y);
  };
  const hoverTarget = hover && !editing ? selectOnClick(design, pageId, hover, selection) : null;
  const sameAsSelection = hoverTarget && selection && hoverTarget.nodeId === selection.nodeId && hoverTarget.itemId === selection.itemId;
  const selRect = selection ? bridge.rectOf(selection.nodeId, selection.itemId) : null;
  const hoverRect = hoverTarget && !sameAsSelection ? bridge.rectOf(hoverTarget.nodeId, hoverTarget.itemId) : null;
  const editRect = editing ? bridge.rectOf(editing.nodeId) : null;
  const selNode = selection && !selection.itemId ? findNode(design, selection.nodeId)?.node : undefined;
  const handleRect = selNode && (selNode as { position?: unknown }).position && !editing ? selRect : null;

  return (
    <>
      <div
        data-testid="canvas-layer"
        className="absolute inset-0"
        style={{ pointerEvents: editing ? 'none' : 'auto' }}
        onPointerMove={(e) => setHover(hitAt(e))}
        onPointerLeave={() => setHover(null)}
        onPointerDown={(e) => gestures.down(e, hitAt(e)?.nodeId ?? null)}
        onClick={(e) => !gestures.takeClickSuppressed() && click(hitAt(e))}
        onDoubleClick={(e) => {
          const hit = hitAt(e);
          if (!doubleClick(hit) || !hit) return;
          if (isTextNode(design, hit.nodeId)) startEditing(bridge, hit.nodeId, pointOf(e));
          else if ((findNode(design, hit.nodeId)?.node as { type?: string } | undefined)?.type === 'image') useCanvasStore.getState().setCropNode(hit.nodeId);
        }}
      />
      <Overlay
        scale={scale} selection={selRect} hover={hoverRect} label={selection && !editing ? (cropping === selection.nodeId ? 'Drag to reposition the picture' : nameOf(design, selection.nodeId)) : undefined}
        drop={gestures.drop} guides={gestures.guides} handle={handleRect} onHandleDown={gestures.handleDown}
      />
      {editing && editRect && <TextEditBar doc={editing.doc} rect={editRect} scale={scale} />}
    </>
  );
}
