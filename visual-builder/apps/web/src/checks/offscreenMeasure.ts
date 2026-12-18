import { CANVAS, type Design, type PageMeasurement } from '@vb/schema';
import { measurePage } from '@vb/measure/dom';
import { renderPage, type RenderCtx } from '@vb/renderer';
import { CANVAS_SANDBOX, whenFrameReady, withCsp } from '../canvas/frame.ts';

/** Renders a page into a hidden 1080×1350 frame (no scripts) and measures it; the frame is removed afterwards. */
export async function offscreenMeasure(design: Design, pageId: string, ctx: RenderCtx): Promise<PageMeasurement> {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', CANVAS_SANDBOX);
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:-20000px;top:0;width:${CANVAS.w}px;height:${CANVAS.h}px;border:0;visibility:hidden;pointer-events:none`;
  try {
    const loaded = new Promise<void>((resolve) => frame.addEventListener('load', () => resolve(), { once: true }));
    frame.srcdoc = withCsp(renderPage(design, pageId, ctx));
    document.body.appendChild(frame);
    await loaded;
    const doc = frame.contentDocument!;
    await whenFrameReady(doc);
    return measurePage(pageId, doc) as PageMeasurement;
  } finally {
    frame.remove();
  }
}
