import { useEffect, useMemo, useState } from 'react';
import { findNode } from '@vb/ops';
import { computeCrop, type Crop } from '@vb/renderer';
import type { Design, ImageNode } from '@vb/schema';
import { dragFocus } from '../panels/imageMath.ts';
import { useProject } from '../state/projectStore.ts';
import type { Rect } from './bridge.ts';
import { useCanvasStore } from './canvasStore.ts';
import type { DropLine } from './Overlay.tsx';
import { currentAfterId, dropAfterId } from './reorder.ts';
import { pathTo } from './selection.ts';
import { clampOnPage, snap, snapEdge, type SnapGuide } from './snap.ts';
import { usePreviewStore } from './usePreview.ts';

const START_PX = 4;
const MIN_W = 40;

type Sibling = { id: string; rect: Rect };
type Gesture =
  | { kind: 'pending'; nodeId: string; clientX: number; clientY: number; projectId: string }
  | { kind: 'free'; nodeId: string; start: { x: number; y: number }; rect: Rect; nudge: { x: number; y: number }; projectId: string }
  | { kind: 'reorder'; nodeId: string; parentId: string; parentRect: Rect; axis: 'x' | 'y'; siblings: Sibling[]; afterId: string | null; projectId: string }
  | { kind: 'width'; nodeId: string; rect: Rect; projectId: string }
  | { kind: 'focus'; nodeId: string; start: { x: number; y: number }; focus: { x: number; y: number }; crop: Crop; flip: boolean; projectId: string };

const isFree = (design: Design, id: string) => !!(findNode(design, id)?.node as { position?: unknown } | undefined)?.position;

/** Page point of a parent-window pointer event, through the canvas box (same origin and size as the frame). */
function pagePoint(e: PointerEvent): { x: number; y: number } | null {
  const bridge = useCanvasStore.getState().bridge;
  const box = document.querySelector('[data-testid="canvas-box"]');
  if (!bridge || !box) return null;
  return bridge.toPagePoint(e.clientX, e.clientY, box.getBoundingClientRect());
}

/** The drop line between siblings at the gap after `afterId` (or before the first). */
function dropLine(g: Extract<Gesture, { kind: 'reorder' }>): DropLine | null {
  const others = g.siblings.filter((s) => s.id !== g.nodeId);
  if (others.length === 0) return null;
  const i = g.afterId === null ? -1 : others.findIndex((s) => s.id === g.afterId);
  const before = i >= 0 ? others[i]!.rect : null;
  const after = others[i + 1]?.rect ?? null;
  if (g.axis === 'y') {
    const y = before && after ? (before.y + before.h + after.y) / 2 : before ? before.y + before.h + 4 : after!.y - 4;
    return { x: g.parentRect.x, y, w: g.parentRect.w, h: 0 };
  }
  const x = before && after ? (before.x + before.w + after.x) / 2 : before ? before.x + before.w + 4 : after!.x - 4;
  return { x, y: g.parentRect.y, w: 0, h: g.parentRect.h };
}

/**
 * Dragging on the canvas: reorder a laid-out part among its siblings, move a free part with snapping and clamping,
 * or drag a free part's width handle. Starts after 4px; a free move or resize previews and commits once on release.
 */
export function useGestures() {
  const [drop, setDrop] = useState<DropLine | null>(null);
  const [guides, setGuides] = useState<SnapGuide[]>([]);

  const api = useMemo(() => {
    let g: Gesture | null = null;
    let suppressClick = false;

    const end = () => {
      g = null;
      setDrop(null);
      setGuides([]);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    const cancel = () => {
      if (!g) return;
      if (g.kind === 'free' || g.kind === 'width' || g.kind === 'focus') usePreviewStore.getState().cancel();
      end();
    };

    function listen() {
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    }

    function begin(e: PointerEvent, cur: Extract<Gesture, { kind: 'pending' }>) {
      const { design } = useProject.getState();
      const bridge = useCanvasStore.getState().bridge;
      const p = pagePoint(e);
      const rect = bridge?.rectOf(cur.nodeId);
      const hit = design ? findNode(design, cur.nodeId) : null;
      if (!design || !bridge || !p || !rect || !hit?.parent) return end();
      suppressClick = true;
      if (isFree(design, cur.nodeId)) {
        // The rect on screen includes the node's `move` nudge; the position does not.
        const nudge = (hit.node as { move?: { x: number; y: number } }).move ?? { x: 0, y: 0 };
        g = { kind: 'free', nodeId: cur.nodeId, start: p, rect, nudge, projectId: cur.projectId };
        return;
      }
      const parentEl = bridge.element(hit.parent.id);
      const cs = parentEl ? bridge.doc.defaultView?.getComputedStyle(parentEl) : undefined;
      const axis: 'x' | 'y' = cs && cs.display.includes('flex') && cs.flexDirection.startsWith('row') ? 'x' : 'y';
      const siblings = (hit.parent.children ?? [])
        .filter((c) => !(c as { position?: unknown }).position)
        .map((c) => ({ id: c.id, rect: bridge.rectOf(c.id) }))
        .filter((s): s is Sibling => s.rect !== null);
      const parentRect = bridge.rectOf(hit.parent.id) ?? { x: 0, y: 0, w: 1080, h: 1350 };
      g = { kind: 'reorder', nodeId: cur.nodeId, parentId: hit.parent.id, parentRect, axis, siblings, afterId: currentAfterId(design, cur.nodeId), projectId: cur.projectId };
    }

    function onMove(e: PointerEvent) {
      if (!g) return;
      if (g.kind === 'pending') {
        if (Math.hypot(e.clientX - g.clientX, e.clientY - g.clientY) < START_PX) return;
        begin(e, g);
      }
      const now = g as Gesture | null;
      const p = pagePoint(e);
      if (!now || !p) return;
      if (now.kind === 'free') {
        const moved = clampOnPage({ ...now.rect, x: now.rect.x + p.x - now.start.x, y: now.rect.y + p.y - now.start.y });
        const s = snap(moved);
        const at = clampOnPage({ ...moved, x: s.x, y: s.y });
        setGuides(s.guides);
        usePreviewStore.getState().preview([
          { op: 'set', id: now.nodeId, path: 'position.x', value: Math.round(at.x - now.nudge.x) },
          { op: 'set', id: now.nodeId, path: 'position.y', value: Math.round(at.y - now.nudge.y) },
        ]);
      } else if (now.kind === 'reorder') {
        now.afterId = dropAfterId(now.siblings, p, now.axis, now.nodeId);
        setDrop(dropLine(now));
      } else if (now.kind === 'focus') {
        const f = dragFocus(now.crop, now.focus, p.x - now.start.x, p.y - now.start.y, now.flip);
        usePreviewStore.getState().preview([{ op: 'set', id: now.nodeId, path: 'focus', value: f }]);
      } else if (now.kind === 'width') {
        const edge = snapEdge(p.x, 'x');
        const w = Math.max(MIN_W, Math.round(edge.at - now.rect.x));
        setGuides(edge.guide && w > MIN_W ? [edge.guide] : []);
        usePreviewStore.getState().preview([{ op: 'set', id: now.nodeId, path: 'position.w', value: w }]);
      }
    }

    function onUp() {
      const cur = g;
      end();
      if (!cur || cur.kind === 'pending') return;
      const { meta, design, applyOps } = useProject.getState();
      if (meta?.id !== cur.projectId || !design) {
        usePreviewStore.getState().cancel();
        return;
      }
      if (cur.kind === 'free') void usePreviewStore.getState().commit('Move');
      else if (cur.kind === 'width') void usePreviewStore.getState().commit('Resize');
      else if (cur.kind === 'focus') void usePreviewStore.getState().commit('Reposition');
      else if (cur.afterId !== currentAfterId(design, cur.nodeId)) {
        void applyOps([{ op: 'move', id: cur.nodeId, parentId: cur.parentId, afterId: cur.afterId }], 'Reorder');
      }
    }

    return {
      /** Pointer down on the canvas: a drag may start on the selected part (never the page root or a block item). */
      down(e: React.PointerEvent, hitNodeId: string | null) {
        suppressClick = false;
        const { design, selection, meta } = useProject.getState();
        if (e.button !== 0 || !design || !meta || !selection || selection.itemId || !hitNodeId) return;
        if (design.pages.some((p) => p.root.id === selection.nodeId)) return;
        if (!pathTo(design, hitNodeId)?.some((n) => n.id === selection.nodeId)) return;
        if (useCanvasStore.getState().cropNodeId === selection.nodeId) {
          const img = findNode(design, selection.nodeId)?.node as ImageNode | undefined;
          const asset = img ? useProject.getState().assets[img.asset] : undefined;
          const start = pagePoint(e.nativeEvent);
          if (!img || img.type !== 'image' || !start) return;
          const natural = asset ? { w: asset.width, h: asset.height } : { w: img.frame.w, h: img.frame.h };
          suppressClick = true;
          g = { kind: 'focus', nodeId: img.id, start, focus: img.focus, crop: computeCrop(natural, img.frame, img.focus, img.zoom, img.flip), flip: !!img.flip, projectId: meta.id };
          listen();
          return;
        }
        g = { kind: 'pending', nodeId: selection.nodeId, clientX: e.clientX, clientY: e.clientY, projectId: meta.id };
        listen();
      },
      /** Pointer down on the width handle of the selected free part. */
      handleDown(e: React.PointerEvent) {
        e.stopPropagation();
        e.preventDefault();
        const { selection, meta } = useProject.getState();
        const rect = selection ? useCanvasStore.getState().bridge?.rectOf(selection.nodeId) : null;
        if (!selection || !meta || !rect) return;
        suppressClick = true;
        g = { kind: 'width', nodeId: selection.nodeId, rect, projectId: meta.id };
        listen();
      },
      /** True once after a drag, so the click that ends it does not change the selection. */
      takeClickSuppressed(): boolean {
        const s = suppressClick;
        suppressClick = false;
        return s;
      },
      cancel,
      end,
    };
  }, []);

  useEffect(() => api.end, [api]);

  return { drop, guides, ...api };
}
