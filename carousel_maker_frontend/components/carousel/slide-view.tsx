'use client';

import { CANVAS } from '@vb/schema';
import { useCallback, useEffect, useRef, useState } from 'react';
import { frameOf, contains, type Point } from '@/lib/carousel/geometry';
import { endGesture, inGesture, settleGestures, startMove, startSize, stepGesture } from '@/lib/carousel/gestures';
import { deeper, elementOf, isText, pick } from '@/lib/carousel/pick';
import { handlesFor, type Handle, type Handles } from '@/lib/carousel/sizer';
import { docOf, elementFor, mountSlide, redraw, refreshFrame, slideHtml } from '@/lib/carousel/slides';
import { goTo, nodeOf, notify, select, useCarousel, useLive } from '@/lib/carousel/store';
import { canType, startTyping, stopTyping } from '@/lib/carousel/typing';
import { cn } from '@/lib/utils';
import { Overlay } from './overlay';

type Press = { id: string | null; handle: Handle | null; wasSelected: boolean; from: { x: number; y: number }; started: boolean };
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

/** Takes the pointer over the open slide. While typing it steps aside, so that the text itself gets it. */
function ActiveLayer({ pageId, scale, canDrag }: { pageId: string; scale: number; canDrag: boolean }) {
  const selection = useCarousel((s) => s.selection);
  const editing = useCarousel((s) => s.editing);
  const drawn = useLive((s) => s.drawn);
  const layer = useRef<HTMLDivElement>(null);
  const press = useRef<Press | null>(null);
  const last = useRef<{ x: number; y: number; shift: boolean; free: boolean } | null>(null);
  const tick = useRef(0);
  const [handles, setHandles] = useState<Handles | null>(null);

  useEffect(() => {
    refreshFrame();
    const [el, node] = [elementFor(selection), nodeOf(selection)];
    // Which handles a part has can only be read from the drawn slide.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHandles(el && node && canDrag ? handlesFor(node, el) : null);
  }, [selection, drawn, canDrag, pageId]);

  useEffect(() => () => { settleGestures(); stopTyping(); cancelAnimationFrame(tick.current); useLive.setState({ hover: null }); }, []);

  const at = (e: { clientX: number; clientY: number }): Point => {
    const r = layer.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };

  const step = () => {
    const [p, to] = [press.current, last.current];
    if (p && to && inGesture()) stepGesture({ x: (to.x - p.from.x) / scale, y: (to.y - p.from.y) / scale }, scale, { shift: to.shift, free: to.free });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const doc = docOf(pageId);
    if (e.button !== 0 || !doc) return;
    e.stopPropagation();
    settleGestures();
    stopTyping();
    (document.activeElement as HTMLElement | null)?.blur?.();
    const target = e.target as HTMLElement;
    const handle = target.dataset.handle?.split(',').map(Number);
    const p = at(e);
    const now = useCarousel.getState().selection;
    const frame = useLive.getState().frame;
    // A selected part is taken wherever its box is pressed, also where something else lies over it.
    const slack = frame ? Math.max(0, (8 / scale - Math.min(frame.w, frame.h)) / 2) : 0;
    const wasSelected = !!now && !!frame && (!!handle || contains(frame, p, slack));
    const id = wasSelected ? now : pick(doc, p, now);
    if (!wasSelected) select(id);
    press.current = { id, handle: handle ? { x: handle[0] as Handle['x'], y: handle[1] as Handle['y'] } : null, wasSelected, from: { x: e.clientX, y: e.clientY }, started: false };
    layer.current!.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p) {
      const point = at(e);
      cancelAnimationFrame(tick.current);
      tick.current = requestAnimationFrame(() => {
        const doc = docOf(pageId);
        const { selection: now, editing: typing } = useCarousel.getState();
        const id = doc && !typing ? pick(doc, point, now) : null;
        const el = id && id !== now && doc ? elementOf(doc, id) : null;
        useLive.setState({ hover: el ? frameOf(el) : null });
      });
      return;
    }
    last.current = { x: e.clientX, y: e.clientY, shift: e.shiftKey, free: e.metaKey || e.ctrlKey };
    if (!p.started) {
      if (!canDrag || !p.id || Math.hypot(e.clientX - p.from.x, e.clientY - p.from.y) < DRAG_PX) return;
      p.started = p.handle ? startSize(p.id, p.handle) : startMove(p.id);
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
      if (inGesture()) { last.current = { x: e.clientX, y: e.clientY, shift: e.shiftKey, free: e.metaKey || e.ctrlKey }; step(); }
      endGesture(true);
    } else if (p.wasSelected && !p.handle) {
      const doc = docOf(pageId);
      if (doc) select(pick(doc, at(e), useCarousel.getState().selection));
    }
    press.current = null;
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const doc = docOf(pageId);
    const { selection: now } = useCarousel.getState();
    if (!doc || !now) return;
    if (canType(now)) { startTyping(now, at(e)); return; }
    const next = deeper(doc, at(e), now);
    const el = elementFor(now);
    if (next) select(next);
    else if (el && isText(el)) notify('Words inside a drawing cannot be typed in yet. Their size, colour and place can be changed.');
  };

  return (
    <div
      ref={layer}
      data-active-layer
      className={cn('absolute inset-0 z-10 touch-none', editing && 'pointer-events-none')}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { press.current = null; endGesture(false); }}
      onPointerLeave={() => { cancelAnimationFrame(tick.current); if (!press.current) useLive.setState({ hover: null }); }}
      onDoubleClick={onDoubleClick}
    >
      <Overlay scale={scale} handles={editing ? null : handles} typing={!!editing} />
    </div>
  );
}
