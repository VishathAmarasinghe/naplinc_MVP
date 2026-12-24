'use client';

import { CANVAS } from '@vb/schema';
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { goBy, goTo, select, setZoom, useCarousel, ZOOMS } from '@/lib/carousel/store';
import { stopTyping } from '@/lib/carousel/typing';
import { cn } from '@/lib/utils';
import { SlideView } from './slide-view';

/** Room above the slide for the bar, below it for the grip of a small part, and beside it for a look at the neighbours. */
const ROOM = { top: 64, bottom: 28, side: 72 };

export function SlideRail({ canDrag }: { canDrag: boolean }) {
  const design = useCarousel((s) => s.view?.design);
  const pageId = useCarousel((s) => s.pageId);
  const zoom = useCarousel((s) => s.zoom);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const placed = useRef<{ scale: number } | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const fit = Math.max(0.1, Math.min((size.h - ROOM.top - ROOM.bottom) / CANVAS.h, (size.w - 2 * ROOM.side) / CANVAS.w));
  const scale = zoom ?? fit;
  const pages = design?.pages ?? [];
  const index = pages.findIndex((p) => p.id === pageId);

  // The open slide stays in full view. Smooth only when another slide is opened, not while the size changes.
  useLayoutEffect(() => {
    const el = box.current;
    const slide = el?.querySelector<HTMLElement>(`[data-slide="${pageId}"]`);
    if (!el || !slide || !size.w) return;
    const smooth = placed.current !== null && placed.current.scale === scale;
    placed.current = { scale };
    const left = slide.offsetLeft - (el.clientWidth - slide.offsetWidth) / 2;
    el.scrollTo({ left, ...(smooth ? {} : { top: 0 }), behavior: smooth ? 'smooth' : 'instant' });
  }, [pageId, scale, size.w]);

  // Cmd + wheel (and the pinch of a trackpad) zooms.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.metaKey && !e.ctrlKey) return;
      e.preventDefault();
      setZoom((useCarousel.getState().zoom ?? fit) * Math.exp(-e.deltaY / 300));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [fit]);

  const nextZoom = (up: boolean) => setZoom((up ? ZOOMS.find((z) => z > scale + 0.01) : [...ZOOMS].reverse().find((z) => z < scale - 0.01)) ?? scale);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="absolute inset-0 opacity-40" style={{ backgroundImage: 'radial-gradient(circle, hsl(var(--border)) 1px, transparent 1px)', backgroundSize: '20px 20px' }} aria-hidden />
      <div
        ref={box}
        data-rail
        className="relative min-h-0 flex-1 overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onPointerDown={() => { stopTyping(); select(null); }}
      >
        {size.w ? (
          <div className="flex min-h-full w-max items-center gap-0.5" style={{ padding: `${ROOM.top}px 24px ${ROOM.bottom}px` }}>
            {pages.map((p, i) => <SlideView key={p.id} pageId={p.id} number={i + 1} scale={scale} active={p.id === pageId} canDrag={canDrag} />)}
          </div>
        ) : null}
      </div>

      <div className="relative z-30 flex shrink-0 items-center justify-center gap-4 border-t border-border bg-card/80 px-4 py-2 backdrop-blur-sm">
        <nav aria-label="Slides" className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="Previous slide" disabled={index <= 0} onClick={() => goBy(-1)}><ChevronLeft /></Button>
          {pages.map((p, i) => (
            <button
              key={p.id}
              type="button"
              aria-label={`Slide ${i + 1}`}
              aria-current={p.id === pageId ? 'true' : undefined}
              onClick={() => goTo(p.id)}
              className={cn('h-7 min-w-7 rounded-md border px-1.5 text-xs font-medium tabular-nums transition-colors', p.id === pageId ? 'border-primary bg-primary/15 text-primary' : 'border-border bg-background text-muted-foreground hover:border-primary/35 hover:text-primary')}
            >
              {i + 1}
            </button>
          ))}
          <Button variant="ghost" size="icon-sm" aria-label="Next slide" disabled={index >= pages.length - 1} onClick={() => goBy(1)}><ChevronRight /></Button>
        </nav>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="Zoom out" onClick={() => nextZoom(false)}><Minus /></Button>
          <button type="button" title="Fit to the window" onClick={() => setZoom(null)} className={cn('w-12 rounded-md py-1 text-xs tabular-nums hover:bg-muted', zoom === null ? 'text-muted-foreground' : 'text-primary')}>
            {Math.round(scale * 100)}%
          </button>
          <Button variant="ghost" size="icon-sm" aria-label="Zoom in" onClick={() => nextZoom(true)}><Plus /></Button>
        </div>
      </div>
    </div>
  );
}
