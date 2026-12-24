'use client';

import { CANVAS } from '@vb/schema';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isGroup } from '@/lib/carousel/actions';
import { startCopy } from '@/lib/carousel/copies';
import { isPicture, startCropDrag, startCropping, stopCropping } from '@/lib/carousel/crop';
import { frameOf, contains, type Point } from '@/lib/carousel/geometry';
import { endGesture, handlesOf, inGesture, settleGestures, startMove, startSize, startTurn, stepGesture } from '@/lib/carousel/gestures';
import { endMarquee, startMarquee, stepMarquee } from '@/lib/carousel/marquee';
import { deeper, elementOf, pick } from '@/lib/carousel/pick';
import type { Handle, Handles } from '@/lib/carousel/sizer';
import { docOf, mountSlide, redraw, refreshFrame, slideHtml } from '@/lib/carousel/slides';
import { choose, goTo, isPinned, nodeOf, select, selectGround, toggle, useCarousel, useLive, withGroup } from '@/lib/carousel/store';
import { canPutStyle, putStyle } from '@/lib/carousel/style';
import { canType, isDrawnText, startTyping, stopTyping } from '@/lib/carousel/typing';
import { cn } from '@/lib/utils';
import { Overlay } from './overlay';

/** What the pressed pointer will do once it is dragged. */
type Press = {
  does: 'move' | 'size' | 'turn' | 'crop' | 'frame';
  handle: Handle | null;
  /** The press was on something already selected: only letting go without a drag selects anew. */
  wasSelected: boolean;
  from: { x: number; y: number }; at: Point; started: boolean;
};
/** So many screen pixels make a click a drag. */
const DRAG_PX = 3;

export function SlideView({ pageId, number, scale, active, canDrag }: { pageId: string; number: number; scale: number; active: boolean; canDrag: boolean }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [html] = useState(() => slideHtml(pageId));
  const unmount = useRef<(() => void) | null>(null);

  const onLoad = useCallback(() => {
    const doc = frameRef.current?.contentDocument;
    if (!doc?.querySelector('[data-vb-page]')) return;
    unmount.current?.();
    unmount.current = mountSlide(pageId, doc);
  }, [pageId]);

  useEffect(() => {
    onLoad(); // the frame may have loaded before React listened
    return () => unmount.current?.();
  }, [onLoad]);

  // Straight from the store: an edit that is undone at once is no change for React, but the slide has to follow both steps.
  useEffect(() => useCarousel.subscribe((now, was) => {
    if (now.view?.design !== was.view?.design || now.loaded !== was.loaded) redraw(pageId);
  }), [pageId]);

  const [w, h] = [CANVAS.w * scale, CANVAS.h * scale];
  return (
    <div data-slide={pageId} className={cn('relative shrink-0 bg-card shadow-md', active ? 'z-10' : 'z-0')} style={{ width: w, height: h }}>
      <div className="absolute inset-0 overflow-hidden">
        <iframe
          ref={frameRef}
          title={`Slide ${number}`}
          // No scripts run inside: the page around it does all the work.
          sandbox="allow-same-origin"
          srcDoc={html}
          onLoad={onLoad}
          tabIndex={-1}
          className="block origin-top-left border-0"
          style={{ width: CANVAS.w, height: CANVAS.h, transform: `scale(${scale})` }}
        />
      </div>
      {active ? (
        <ActiveLayer pageId={pageId} scale={scale} canDrag={canDrag} />
      ) : (
        <button type="button" aria-label={`Open slide ${number}`} onClick={() => goTo(pageId)} className="absolute inset-0 cursor-pointer bg-background/25 transition-colors hover:bg-transparent" />
      )}
      <div className={cn('pointer-events-none absolute inset-0', active ? 'outline-1 outline-primary/40' : 'outline-1 outline-border')} />
    </div>
  );
}

/** A click selects a group as one; inside a group that was gone into, its parts one by one. */
function chooseAt(id: string | null): void {
  if (!id) { selectGround(); return; }
  const { chosen } = useCarousel.getState();
  const group = nodeOf(id)?.group;
  if (group && !(chosen.length === 1 && nodeOf(chosen[0]!)?.group === group)) choose(withGroup(id));
  else select(id);
}

/** Takes the pointer over the open slide. While typing it steps aside, so that the text itself gets it. */
function ActiveLayer({ pageId, scale, canDrag }: { pageId: string; scale: number; canDrag: boolean }) {
  const chosen = useCarousel((s) => s.chosen);
  const design = useCarousel((s) => s.view?.design);
  const editing = useCarousel((s) => s.editing);
  const cropping = useCarousel((s) => s.cropping);
  const painting = useCarousel((s) => s.painting);
  const drawn = useLive((s) => s.drawn);
  const layer = useRef<HTMLDivElement>(null);
  const press = useRef<Press | null>(null);
  const last = useRef<{ x: number; y: number; shift: boolean; free: boolean } | null>(null);
  const tick = useRef(0);
  const [handles, setHandles] = useState<Handles | null>(null);

  useEffect(() => {
    refreshFrame();
    // Which handles a part has can only be read from the drawn slide.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHandles(canDrag ? handlesOf(chosen) : null);
  }, [chosen, design, drawn, canDrag, pageId]);

  useEffect(() => () => { settleGestures(); endMarquee(); stopTyping(); cancelAnimationFrame(tick.current); useLive.setState({ hover: null }); }, []);

  const at = (e: { clientX: number; clientY: number }): Point => {
    const r = layer.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };
  /** The point lies in the box of what is selected; a thin part is easier to hit. */
  const onSelected = (p: Point): boolean => {
    const { frame } = useLive.getState();
    const { chosen: now } = useCarousel.getState();
    return !!frame && now.length > 0 && contains(frame, p, Math.max(0, (8 / scale - Math.min(frame.w, frame.h)) / 2));
  };

  const step = () => {
    const [p, to] = [press.current, last.current];
    if (!p || !to) return;
    const d = { x: (to.x - p.from.x) / scale, y: (to.y - p.from.y) / scale };
    if (p.does === 'frame') { if (p.started) stepMarquee({ x: p.at.x + d.x, y: p.at.y + d.y }); return; }
    if (inGesture()) stepGesture(d, scale, { shift: to.shift, free: to.free });
  };

  const begin = (p: Press, e: React.PointerEvent): boolean => {
    const ids = useCarousel.getState().chosen;
    switch (p.does) {
      case 'frame': startMarquee(p.at, e.shiftKey); return true;
      case 'size': return startSize(ids, p.handle!);
      case 'turn': return startTurn(ids[0]!, p.at);
      case 'crop': return startCropDrag(ids[0]!);
      case 'move': return e.altKey ? startCopy(ids) : startMove(ids);
    }
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const doc = docOf(pageId);
    if (e.button !== 0 || !doc) return;
    // Ctrl and a click is the right click of a Mac.
    if (e.ctrlKey && /Mac/.test(navigator.platform)) return;
    e.stopPropagation();
    settleGestures();
    stopTyping();
    (document.activeElement as HTMLElement | null)?.blur?.();
    const p = at(e);
    const grip = (e.target as HTMLElement).dataset.handle;
    const state = useCarousel.getState();
    const next = (does: Press['does'], wasSelected: boolean, handle: Handle | null = null) => {
      press.current = { does, handle, wasSelected, from: { x: e.clientX, y: e.clientY }, at: p, started: false };
      layer.current!.setPointerCapture(e.pointerId);
    };

    if (state.painting) {
      const id = pick(doc, p, null);
      if (id && canPutStyle(id, state.painting)) putStyle([id], state.painting);
      useCarousel.setState({ painting: null });
      select(id);
      return;
    }
    if (grip) {
      const [x, y] = grip.split(',').map(Number);
      next(grip === 'turn' ? 'turn' : 'size', true, grip === 'turn' ? null : { x: x as Handle['x'], y: y as Handle['y'] });
      return;
    }
    if (state.cropping) {
      if (onSelected(p)) { next('crop', true); return; }
      stopCropping();
    }
    // A selected part is taken wherever its box is pressed, also where something else lies over it.
    const wasSelected = onSelected(p);
    if (!wasSelected) {
      const id = pick(doc, p, state.selection);
      if (e.shiftKey) { if (id) toggle(id); }
      else if (id) chooseAt(id);
      else select(null);
      if (!id) { next('frame', false); return; }
    }
    // What is locked stays; dragging over it selects what lies on it.
    next(canDrag && useCarousel.getState().chosen.some(isPinned) ? 'frame' : 'move', wasSelected);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p) {
      const point = at(e);
      cancelAnimationFrame(tick.current);
      tick.current = requestAnimationFrame(() => {
        const doc = docOf(pageId);
        const { selection: now, chosen: all, editing: typing, cropping: crop } = useCarousel.getState();
        const id = doc && !typing && !crop ? pick(doc, point, now) : null;
        const el = id && !all.includes(id) && doc ? elementOf(doc, id) : null;
        useLive.setState({ hover: el ? frameOf(el) : null });
      });
      return;
    }
    last.current = { x: e.clientX, y: e.clientY, shift: e.shiftKey, free: e.metaKey || e.ctrlKey };
    if (!p.started) {
      if (!canDrag || Math.hypot(e.clientX - p.from.x, e.clientY - p.from.y) < DRAG_PX) return;
      p.started = begin(p, e);
      if (!p.started) { press.current = null; return; }
    }
    cancelAnimationFrame(tick.current);
    tick.current = requestAnimationFrame(step);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p) return;
    cancelAnimationFrame(tick.current);
    if (p.started) {
      last.current = { x: e.clientX, y: e.clientY, shift: e.shiftKey, free: e.metaKey || e.ctrlKey };
      if (p.does === 'frame' || inGesture()) step();
      if (p.does === 'frame') endMarquee(); else endGesture(true);
    } else if (p.does === 'move' || p.does === 'frame') {
      const doc = docOf(pageId);
      const id = doc && p.wasSelected ? pick(doc, p.at, useCarousel.getState().selection) : null;
      if (p.wasSelected) { if (!e.shiftKey) chooseAt(id); else if (id) toggle(id); }
      else if (p.does === 'frame' && !useCarousel.getState().chosen.length) selectGround();
    }
    press.current = null;
  };

  const broken = () => { press.current = null; cancelAnimationFrame(tick.current); endMarquee(); endGesture(false); };

  const onDoubleClick = (e: React.MouseEvent) => {
    const doc = docOf(pageId);
    const { selection: now, chosen: all } = useCarousel.getState();
    if (!doc || e.shiftKey) return;
    const p = at(e);
    if (isGroup(all)) { const id = pick(doc, p, null); if (id) select(id); return; }
    if (!now) return;
    if (canType(now)) { startTyping(now, p); return; }
    if (isPicture(now)) { startCropping(now); return; }
    const next = deeper(doc, p, now);
    if (next) select(next);
  };

  /** The menu is about what lies under the pointer, or everything selected when it is on that. */
  const onContextMenu = (e: React.MouseEvent) => {
    const doc = docOf(pageId);
    settleGestures();
    stopTyping();
    press.current = null;
    const p = at(e);
    if (doc && !onSelected(p)) chooseAt(pick(doc, p, useCarousel.getState().selection));
  };

  return (
    <div
      ref={layer}
      data-active-layer
      className={cn('absolute inset-0 z-10 touch-none', editing && !isDrawnText(editing) && 'pointer-events-none', painting && 'cursor-copy', cropping && 'cursor-move')}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={broken}
      onPointerLeave={() => { if (!press.current) { cancelAnimationFrame(tick.current); useLive.setState({ hover: null }); } }}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
    >
      <Overlay scale={scale} handles={handles} />
    </div>
  );
}
