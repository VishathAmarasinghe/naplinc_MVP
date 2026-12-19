import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CANVAS, type Design } from '@vb/schema';
import { renderPage, type RenderMode } from '@vb/renderer';
import { useProject } from '../state/projectStore.ts';
import { CANVAS_SANDBOX, whenFrameReady, withCsp } from './frame.ts';
import { usePreviewStore } from './usePreview.ts';
import { useRenderCtx } from './useRenderCtx.ts';

type Props = {
  pageId: string;
  mode?: RenderMode;
  /** Fixed scale (thumbnails); otherwise the page is fitted to the space available. */
  scale?: number;
  /** Called with the frame's document after every redraw, once its fonts and images have loaded. */
  onFrameReady?: (doc: Document, scale: number) => void;
  /** Drawn over the page, in the same box as the frame (selection, handles, guides). */
  overlay?: (scale: number) => ReactNode;
  /** Changing it forces a redraw of the same design (to drop unsaved typing in the frame). */
  nonce?: number;
  /** Shows this design instead of the project's (a concept preview, read-only). */
  design?: Design;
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

type Frame = { id: number; srcDoc: string };
let frameSeq = 0;

/**
 * One page of the design in a sandboxed, script-free iframe, hidden until its fonts and images are ready.
 * A redraw loads into a second, hidden frame and swaps when ready, so edits never flash an empty page.
 * The canvas shows the local preview (a drag or slider in progress) when there is one.
 */
export function CanvasView({ pageId, mode = 'canvas', scale: fixed, onFrameReady, overlay, nonce = 0, design: shown }: Props) {
  const thumb = mode === 'thumbnail';
  const committed = useProject((s) => s.design);
  const previewDesign = usePreviewStore((s) => s.previewDesign);
  const design = shown ?? ((!thumb && previewDesign) || committed);
  const ctx = useRenderCtx(mode);
  const box = useRef<HTMLDivElement>(null);
  const scale = useFitScale(box, fixed);
  const srcDoc = useMemo(() => {
    if (!design || !ctx || !design.pages.some((p) => p.id === pageId)) return null;
    if (!thumb) performance.mark('vb:redraw-start');
    return withCsp(renderPage(design, pageId, ctx)) + (nonce ? `<!-- redraw ${nonce} -->` : '');
  }, [design, ctx, pageId, thumb, nonce]);

  const [frames, setFrames] = useState<Frame[]>([]);
  const [shownId, setShownId] = useState<number | null>(null);
  const framesRef = useRef(frames);
  framesRef.current = frames;
  const shownRef = useRef(shownId);
  shownRef.current = shownId;
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const readyCb = useRef(onFrameReady);
  readyCb.current = onFrameReady;

  useEffect(() => {
    if (srcDoc === null) {
      setFrames([]);
      setShownId(null);
      return;
    }
    // Keep the frame on screen; replace any frame still loading with the newest render.
    setFrames((fs) => {
      const shown = fs.filter((f) => f.id === shownRef.current);
      if (shown[0]?.srcDoc === srcDoc) return shown;
      const loading = fs.find((f) => f.id !== shownRef.current && f.srcDoc === srcDoc);
      return [...shown, loading ?? { id: ++frameSeq, srcDoc }];
    });
  }, [srcDoc]);

  async function onLoad(f: Frame, el: HTMLIFrameElement) {
    const doc = el.contentDocument;
    if (!doc) return;
    await whenFrameReady(doc);
    const fs = framesRef.current;
    const i = fs.findIndex((x) => x.id === f.id);
    if (i < 0 || i !== fs.length - 1) return; // a newer render replaced this one while it loaded
    setFrames(fs.slice(i));
    setShownId(f.id);
    readyCb.current?.(doc, scaleRef.current);
  }

  return (
    <div ref={box} className={thumb ? 'relative' : 'relative h-full w-full'} style={thumb ? { width: CANVAS.w * scale, height: CANVAS.h * scale } : undefined}>
      {frames.length > 0 && scale > 0 && (
        <div
          data-testid={thumb ? undefined : 'canvas-box'}
          className="absolute overflow-hidden bg-background shadow-sm"
          style={{
            width: CANVAS.w * scale, height: CANVAS.h * scale,
            left: thumb ? 0 : `calc(50% - ${(CANVAS.w * scale) / 2}px)`, top: thumb ? 0 : `calc(50% - ${(CANVAS.h * scale) / 2}px)`,
            borderRadius: thumb ? 4 : 8,
          }}
        >
          {frames.map((f, i) => {
            const shown = f.id === shownId;
            return (
              <iframe
                key={f.id}
                title={thumb ? `Page ${pageId} thumbnail` : 'Canvas'}
                data-testid={i === 0 ? (thumb ? 'thumb-frame' : 'canvas-frame') : 'frame-next'}
                sandbox={CANVAS_SANDBOX}
                srcDoc={f.srcDoc}
                onLoad={(e) => void onLoad(f, e.currentTarget)}
                tabIndex={thumb || !shown ? -1 : 0}
                style={{
                  position: 'absolute', left: 0, top: 0,
                  width: CANVAS.w, height: CANVAS.h, border: 0, display: 'block',
                  transform: `scale(${scale})`, transformOrigin: '0 0',
                  visibility: shown ? 'visible' : 'hidden',
                  pointerEvents: thumb || !shown ? 'none' : 'auto',
                }}
              />
            );
          })}
          {!thumb && shownId !== null && overlay?.(scale)}
        </div>
      )}
    </div>
  );
}
