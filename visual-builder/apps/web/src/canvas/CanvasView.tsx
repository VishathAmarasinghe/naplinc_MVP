import { useEffect, useMemo, useRef, useState } from 'react';
import { CANVAS } from '@vb/schema';
import { renderPage, type RenderMode } from '@vb/renderer';
import { useProject } from '../state/projectStore.ts';
import { CANVAS_SANDBOX, whenFrameReady, withCsp } from './frame.ts';
import { useRenderCtx } from './useRenderCtx.ts';

type Props = {
  pageId: string;
  mode?: RenderMode;
  /** Fixed scale (thumbnails); otherwise the page is fitted to the space available. */
  scale?: number;
  /** Called with the frame's document once its fonts and images have loaded (spec 03 edits through it). */
  onFrameReady?: (doc: Document) => void;
};

function useFitScale(ref: React.RefObject<HTMLDivElement | null>, fixed: number | undefined): number {
  const [scale, setScale] = useState(fixed ?? 0);
  useEffect(() => {
    if (fixed !== undefined) return;
    const el = ref.current;
    if (!el) return;
    const fit = () => setScale(Math.max(0, Math.min(el.clientWidth / CANVAS.w, el.clientHeight / CANVAS.h)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, fixed]);
  return fixed ?? scale;
}

/** One page of the design in a sandboxed, script-free iframe, hidden until its fonts and images are ready. */
export function CanvasView({ pageId, mode = 'canvas', scale: fixed, onFrameReady }: Props) {
  const design = useProject((s) => s.design);
  const ctx = useRenderCtx(mode);
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const scale = useFitScale(box, fixed);
  const srcDoc = useMemo(() => (design && ctx && design.pages.some((p) => p.id === pageId) ? withCsp(renderPage(design, pageId, ctx)) : null), [design, ctx, pageId]);
  const [readyDoc, setReadyDoc] = useState<string | null>(null);
  const latest = useRef(srcDoc);
  latest.current = srcDoc;

  async function onLoad() {
    const doc = frame.current?.contentDocument;
    const mine = srcDoc;
    if (!doc || mine === null) return;
    await whenFrameReady(doc);
    if (latest.current !== mine) return; // a newer render replaced this one while it loaded
    setReadyDoc(mine);
    onFrameReady?.(doc);
  }

  const thumb = mode === 'thumbnail';
  return (
    <div ref={box} className={thumb ? 'relative' : 'relative h-full w-full'} style={thumb ? { width: CANVAS.w * scale, height: CANVAS.h * scale } : undefined}>
      {srcDoc !== null && scale > 0 && (
        <div
          className="absolute overflow-hidden bg-background shadow-sm"
          style={{
            width: CANVAS.w * scale, height: CANVAS.h * scale,
            left: thumb ? 0 : `calc(50% - ${(CANVAS.w * scale) / 2}px)`, top: thumb ? 0 : `calc(50% - ${(CANVAS.h * scale) / 2}px)`,
            borderRadius: thumb ? 4 : 8,
          }}
        >
          <iframe
            ref={frame}
            title={thumb ? `Page ${pageId} thumbnail` : 'Canvas'}
            data-testid={thumb ? 'thumb-frame' : 'canvas-frame'}
            sandbox={CANVAS_SANDBOX}
            srcDoc={srcDoc}
            onLoad={() => void onLoad()}
            tabIndex={thumb ? -1 : 0}
            style={{
              width: CANVAS.w, height: CANVAS.h, border: 0, display: 'block',
              transform: `scale(${scale})`, transformOrigin: '0 0',
              visibility: readyDoc === srcDoc ? 'visible' : 'hidden',
              pointerEvents: thumb ? 'none' : 'auto',
            }}
          />
        </div>
      )}
    </div>
  );
}
