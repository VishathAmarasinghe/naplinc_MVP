import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { findNode, isElement } from '@vb/ops';
import type { Design } from '@vb/schema';
import { useProject } from '../state/projectStore.ts';
import { CanvasBridge, type Hit } from './bridge.ts';
import { CanvasView } from './CanvasView.tsx';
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
    usePreviewStore.getState().cancel();
    editingRef.current?.stop();
    setHover(null);
  }, [pageId, projectId]);

  useCanvasKeys();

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
        click={click} doubleClick={doubleClick} editing={editing} startEditing={startEditing}
      />
    ),
    [doc, pageId, hover, click, doubleClick, editing, startEditing],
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
};

function EditorLayer({ doc, scale, pageId, hover, setHover, click, doubleClick, editing, startEditing }: LayerProps) {
  const design = useProject((s) => s.design);
  const selection = useProject((s) => s.selection);
  const bridge = useMemo(() => (doc ? new CanvasBridge(doc, scale) : null), [doc, scale]);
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

  return (
    <>
      <div
        data-testid="canvas-layer"
        className="absolute inset-0"
        style={{ pointerEvents: editing ? 'none' : 'auto' }}
        onPointerMove={(e) => setHover(hitAt(e))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => click(hitAt(e))}
        onDoubleClick={(e) => {
          const hit = hitAt(e);
          if (doubleClick(hit) && hit && isTextNode(design, hit.nodeId)) startEditing(bridge, hit.nodeId, pointOf(e));
        }}
      />
      <Overlay scale={scale} selection={selRect} hover={hoverRect} label={selection && !editing ? nameOf(design, selection.nodeId) : undefined} />
      {editing && editRect && <TextEditBar doc={editing.doc} rect={editRect} scale={scale} />}
    </>
  );
}
