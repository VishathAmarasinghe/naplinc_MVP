import { CANVAS } from '@vb/schema';
import { Minus, Plus } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu';
import { cn } from '@/lib/utils';
import { CANVAS_SANDBOX, whenFrameReady } from '../../canvas/frame.ts';
import { isGroup } from '../actions.ts';
import { addPicture, isWaiting, replacePicture, uploadPicture } from '../add.ts';
import { startCopy } from '../copies.ts';
import { isPicture, startCropDrag, startCropping, stopCropping } from '../crop.ts';
import { contains, frameOf, type Point } from '../geometry.ts';
import { endGesture, handlesOf, inGesture, settleGestures, startMove, startSize, startTurn, stepGesture } from '../gestures.ts';
import { itemAt } from '../items.ts';
import { onCopy, onKeyDown, onPaste } from '../keys.ts';
import { endMarquee, startMarquee, stepMarquee } from '../marquee.ts';
import type { Entry } from '../menu.ts';
import { kindOf } from '../part.ts';
import { deeper, elementOf, pick } from '../pick.ts';
import type { Handle, Handles } from '../sizer.ts';
import { activeDoc, docOf, elementFor, mountSlide, redraw, refreshFrame, slideHtml } from '../slides.ts';
import { choose, connectionIsBack, isPinned, lookForChanges, nodeOf, select, selectGround, selectItem, setZoom, toggle, useEditor, useLive, withGroup, ZOOMS } from '../store.ts';
import { canPutStyle, putStyle } from '../style.ts';
import { canType, isDrawnText, keepTyping, startTyping, stopTyping } from '../typing.ts';
import { showPart } from '../ui.ts';
import { MenuEntries, openEntries } from './menu-entries.tsx';
import { Overlay } from './overlay.tsx';
import { PartBar } from './part-bar.tsx';

/** Room above the page for the bar, below it for the turn handle, and beside it. */
const ROOM = { top: 64, bottom: 48, side: 32 };

const READY_MS = 4000;

/** Half-done work goes into the queue, which the browser keeps, before the tab can disappear. */
function keepAll(): void { settleGestures(); keepTyping(); }

function useListeners(): void {
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'hidden') keepAll(); else void lookForChanges(); };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCopy);
    document.addEventListener('paste', onPaste);
    window.addEventListener('pagehide', keepAll);
    window.addEventListener('online', connectionIsBack);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCopy);
      document.removeEventListener('paste', onPaste);
      window.removeEventListener('pagehide', keepAll);
      window.removeEventListener('online', connectionIsBack);
      document.removeEventListener('visibilitychange', onVisible);
      select(null);
    };
  }, []);
}

/** The open page with everything that can be done on it, and the zoom below it. `children`: shown beside the zoom. */
export function Canvas({ children }: { children?: React.ReactNode }) {
  const pageId = useEditor((s) => s.pageId);
  const projectId = useEditor((s) => s.loaded?.projectId);
  const zoom = useEditor((s) => s.zoom);
  const box = useRef<HTMLDivElement>(null);
  /** The point in the middle of the view, as a share of the whole area. */
  const middle = useRef({ x: 0.5, y: 0.5 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [entries, setEntries] = useState<Entry[]>([]);
  useListeners();

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const fit = Math.max(0.1, Math.min((size.h - ROOM.top - ROOM.bottom) / CANVAS.h, (size.w - 2 * ROOM.side) / CANVAS.w));
  const scale = zoom ?? fit;

  useLayoutEffect(() => {
    const el = box.current;
    if (el) el.scrollTo({ left: middle.current.x * el.scrollWidth - el.clientWidth / 2, top: middle.current.y * el.scrollHeight - el.clientHeight / 2, behavior: 'instant' });
  }, [scale, size]);

  // Cmd + wheel (and the pinch of a trackpad) zooms.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.metaKey && !e.ctrlKey) return;
      e.preventDefault();
      setZoom((useEditor.getState().zoom ?? fit) * Math.exp(-e.deltaY / 300));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [fit]);

  const nextZoom = (up: boolean) => setZoom((up ? ZOOMS.find((z) => z > scale + 0.01) : [...ZOOMS].reverse().find((z) => z < scale - 0.01)) ?? scale);

  /** A frame that selects can also be begun beside the page. */
  const onPointerDown = (e: React.PointerEvent) => {
    stopTyping();
    if (e.button !== 0) return;
    settleGestures();
    if (!e.shiftKey) select(null);
    useEditor.setState({ painting: null });
    const page = box.current?.querySelector('[data-slide]');
    if (!page) return;
    const r = page.getBoundingClientRect();
    const at = (p: PointerEvent | React.PointerEvent) => ({ x: (p.clientX - r.left) / scale, y: (p.clientY - r.top) / scale });
    startMarquee(at(e), e.shiftKey);
    let drawn = false;
    const move = (p: PointerEvent) => { drawn ||= Math.hypot(p.clientX - e.clientX, p.clientY - e.clientY) > 3; if (drawn) stepMarquee(at(p)); };
    const end = () => {
      endMarquee();
      showPart();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  /** A frame without a picture under the pointer. */
  const waitingAt = (e: React.DragEvent): string | null => {
    const [layer, doc] = [box.current?.querySelector('[data-slide]'), activeDoc()];
    if (!layer || !doc) return null;
    const r = layer.getBoundingClientRect();
    const hit = doc.elementFromPoint((e.clientX - r.left) / scale, (e.clientY - r.top) / scale)?.closest('[data-vb-waiting]');
    return hit?.getAttribute('data-vb-id') ?? null;
  };

  const onDrop = async (e: React.DragEvent) => {
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    const waits = waitingAt(e);
    const asset = await uploadPicture(file);
    if (!asset) return;
    if (waits && isWaiting(waits)) replacePicture(waits, asset); else addPicture(asset);
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <PartBar />
      <ContextMenu onOpenChange={(open) => { if (open) setEntries(openEntries()); }}>
        <ContextMenuTrigger
          ref={box}
          data-rail
          className="relative min-h-0 flex-1 overflow-auto select-none"
          onPointerDown={onPointerDown}
          onScroll={(e) => { const el = e.currentTarget; middle.current = { x: (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth, y: (el.scrollTop + el.clientHeight / 2) / el.scrollHeight }; }}
          onContextMenuCapture={(e) => { if (!(e.target as HTMLElement).closest('[data-active-layer]')) selectGround(); }}
          onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
          onDrop={(e) => void onDrop(e)}
        >
          {size.w && pageId ? (
            <div className="flex min-h-full w-max min-w-full items-center justify-center" style={{ padding: `${ROOM.top}px ${ROOM.side}px ${ROOM.bottom}px` }}>
              <PageView key={`${projectId}/${pageId}`} pageId={pageId} scale={scale} />
            </div>
          ) : null}
        </ContextMenuTrigger>
        <MenuEntries entries={entries} />
      </ContextMenu>

      <div className="flex shrink-0 items-center gap-3 border-t bg-background px-3 py-1.5">
        <div className="min-w-0 flex-1">{children}</div>
        <div role="group" aria-label="Zoom" className="flex shrink-0 items-center gap-0.5">
          <Button variant="ghost" size="icon-sm" aria-label="Zoom out" onClick={() => nextZoom(false)}><Minus /></Button>
          <button type="button" title="Fit to the window" aria-label={`Zoom ${Math.round(scale * 100)}%, fit to the window`} onClick={() => setZoom(null)} className={cn('w-12 rounded-md py-1 text-xs tabular-nums hover:bg-muted', zoom === null ? 'text-muted-foreground' : 'font-medium text-foreground')}>
            {Math.round(scale * 100)}%
          </button>
          <Button variant="ghost" size="icon-sm" aria-label="Zoom in" onClick={() => nextZoom(true)}><Plus /></Button>
        </div>
      </div>
      <SelectionState />
    </div>
  );
}

/** For the browser tests, and in words for whoever cannot see the frame around the part. */
function SelectionState() {
  const [selection, item, editing] = [useEditor((s) => s.selection), useEditor((s) => s.item), useEditor((s) => s.editing)];
  return (
    <>
      <span hidden data-testid="selection">{selection ? `${selection}${item ? `/${item}` : ''}` : ''}</span>
      <span hidden data-testid="editing">{editing ?? ''}</span>
    </>
  );
}

function PageView({ pageId, scale }: { pageId: string; scale: number }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [html] = useState(() => slideHtml(pageId));
  const unmount = useRef<(() => void) | null>(null);
  /** Hidden until its fonts and pictures are there, so that no text shows in a wrong font first. */
  const [ready, setReady] = useState(false);

  const onLoad = useCallback(() => {
    const doc = frameRef.current?.contentDocument;
    if (!doc?.querySelector('[data-vb-page]')) return;
    unmount.current?.();
    unmount.current = mountSlide(pageId, doc);
    // A file that does not come must not keep the page away.
    void Promise.race([whenFrameReady(doc), new Promise((r) => setTimeout(r, READY_MS))]).then(() => setReady(true));
  }, [pageId]);

  useEffect(() => {
    onLoad(); // the frame may have loaded before React listened
    return () => unmount.current?.();
  }, [onLoad]);

  // Straight from the store: an edit that is undone at once is no change for React, but the page has to follow both steps.
  useEffect(() => useEditor.subscribe((now, was) => {
    if (now.view?.design !== was.view?.design || now.loaded !== was.loaded) redraw(pageId);
  }), [pageId]);

  return (
    <div data-slide={pageId} data-testid="canvas-box" className="relative shrink-0 bg-card shadow-md" style={{ width: CANVAS.w * scale, height: CANVAS.h * scale }}>
      <div className="absolute inset-0 overflow-hidden">
        <iframe
          ref={frameRef}
          title="Canvas"
          data-testid="canvas-frame"
          // No scripts run inside: the page around it does all the work.
          sandbox={CANVAS_SANDBOX}
          srcDoc={html}
          onLoad={onLoad}
          tabIndex={-1}
          className="block origin-top-left border-0"
          style={{ width: CANVAS.w, height: CANVAS.h, transform: `scale(${scale})`, visibility: ready ? 'visible' : 'hidden' }}
        />
      </div>
      <ActiveLayer pageId={pageId} scale={scale} />
    </div>
  );
}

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

const isBlock = (id: string | null) => { const n = nodeOf(id); return !!n && kindOf(n) === 'block'; };

/** A click selects a group as one; inside a group that was gone into, its parts one by one. */
function chooseAt(id: string | null): void {
  if (!id) { selectGround(); return; }
  const { chosen } = useEditor.getState();
  const group = nodeOf(id)?.group;
  if (group && !(chosen.length === 1 && nodeOf(chosen[0]!)?.group === group)) choose(withGroup(id));
  else select(id);
}

/** Takes the pointer over the page. While typing it steps aside, so that the text itself gets it. */
function ActiveLayer({ pageId, scale }: { pageId: string; scale: number }) {
  const chosen = useEditor((s) => s.chosen);
  const item = useEditor((s) => s.item);
  const design = useEditor((s) => s.view?.design);
  const editing = useEditor((s) => s.editing);
  const cropping = useEditor((s) => s.cropping);
  const painting = useEditor((s) => s.painting);
  const drawn = useLive((s) => s.drawn);
  const layer = useRef<HTMLDivElement>(null);
  const press = useRef<Press | null>(null);
  const last = useRef<{ x: number; y: number; shift: boolean; free: boolean } | null>(null);
  const tick = useRef(0);
  const [handles, setHandles] = useState<Handles | null>(null);

  useEffect(() => {
    refreshFrame();
    // Which handles a part has can only be read from the drawn page.
    setHandles(handlesOf(chosen));
  }, [chosen, item, design, drawn, pageId]);

  useEffect(() => () => { settleGestures(); endMarquee(); stopTyping(); cancelAnimationFrame(tick.current); useLive.setState({ hover: null }); }, []);

  const at = (e: { clientX: number; clientY: number }): Point => {
    const r = layer.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };
  /** The point lies in the box of what is selected; a thin part is easier to hit. */
  const onSelected = (p: Point): boolean => {
    const { frame } = useLive.getState();
    const { chosen: now } = useEditor.getState();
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
    const ids = useEditor.getState().chosen;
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
    const state = useEditor.getState();
    const next = (does: Press['does'], wasSelected: boolean, handle: Handle | null = null) => {
      press.current = { does, handle, wasSelected, from: { x: e.clientX, y: e.clientY }, at: p, started: false };
      layer.current!.setPointerCapture(e.pointerId);
    };

    if (state.painting) {
      const id = pick(doc, p, null);
      if (id && canPutStyle(id, state.painting)) putStyle([id], state.painting);
      useEditor.setState({ painting: null });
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
    next(useEditor.getState().chosen.some(isPinned) ? 'frame' : 'move', wasSelected);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p) {
      const point = at(e);
      cancelAnimationFrame(tick.current);
      tick.current = requestAnimationFrame(() => {
        const doc = docOf(pageId);
        const { selection: now, chosen: all, editing: typing, cropping: crop } = useEditor.getState();
        const id = doc && !typing && !crop ? pick(doc, point, now) : null;
        const el = id && !all.includes(id) && doc ? elementOf(doc, id) : null;
        useLive.setState({ hover: el ? frameOf(el) : null });
      });
      return;
    }
    last.current = { x: e.clientX, y: e.clientY, shift: e.shiftKey, free: e.metaKey || e.ctrlKey };
    if (!p.started) {
      if (Math.hypot(e.clientX - p.from.x, e.clientY - p.from.y) < DRAG_PX) return;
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
      const { selection: now, item: inside, chosen: all } = useEditor.getState();
      const id = doc && p.wasSelected ? pick(doc, p.at, now) : null;
      if (p.wasSelected && !e.shiftKey) {
        // Inside a block that was gone into, a click goes from item to item.
        if (doc && inside && now && id === now) selectItem(now, itemAt(doc, elementFor(now), p.at));
        else chooseAt(id);
      } else if (p.wasSelected) { if (id) toggle(id); }
      else if (p.does === 'frame' && !all.length) selectGround();
    }
    press.current = null;
    showPart();
  };

  const broken = () => { press.current = null; cancelAnimationFrame(tick.current); endMarquee(); endGesture(false); };

  const onDoubleClick = (e: React.MouseEvent) => {
    const doc = docOf(pageId);
    const { selection: now, chosen: all } = useEditor.getState();
    if (!doc || e.shiftKey) return;
    const p = at(e);
    if (isGroup(all)) { const id = pick(doc, p, null); if (id) select(id); return; }
    if (!now) return;
    if (canType(now)) { startTyping(now, p); return; }
    if (isPicture(now)) { startCropping(now); return; }
    if (isBlock(now)) { selectItem(now, itemAt(doc, elementFor(now), p)); return; }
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
    if (doc && !onSelected(p)) chooseAt(pick(doc, p, useEditor.getState().selection));
  };

  return (
    <div
      ref={layer}
      data-active-layer
      // Seen on every design, the dark ones too: the app's own main colour is black.
      style={{ '--primary': '#7c3aed' } as React.CSSProperties}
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
