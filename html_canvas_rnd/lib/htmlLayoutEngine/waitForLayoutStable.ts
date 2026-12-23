import type { ArtboardBBox } from "./types";

function nextFrame(win: Window): Promise<void> {
  return new Promise((resolve) => {
    win.requestAnimationFrame(() => resolve());
  });
}

async function waitForImages(doc: Document, root: HTMLElement): Promise<void> {
  const images = [
    ...root.querySelectorAll("img"),
    ...doc.querySelectorAll("img"),
  ];

  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) {
            if (typeof img.decode === "function") {
              img.decode().then(() => resolve()).catch(() => resolve());
            } else {
              resolve();
            }
            return;
          }

          const done = () => {
            img.removeEventListener("load", done);
            img.removeEventListener("error", done);
            resolve();
          };
          img.addEventListener("load", done);
          img.addEventListener("error", done);
        })
    )
  );
}

function bboxKey(el: Element, canvasRoot: HTMLElement): string {
  const canvasRect = canvasRoot.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const x = r.left - canvasRect.left;
  const y = r.top - canvasRect.top;
  return `${x.toFixed(2)},${y.toFixed(2)},${r.width.toFixed(2)},${r.height.toFixed(2)}`;
}

function collectProbeKeys(canvasRoot: HTMLElement): string[] {
  const nodes = canvasRoot.querySelectorAll("[data-id]");
  return Array.from(nodes).map((el) => bboxKey(el, canvasRoot));
}

function keysStable(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((k, i) => k === b[i]);
}

export type WaitForLayoutStableOptions = {
  stabilityMaxFrames?: number;
  stabilityEpsilonPx?: number;
};

/**
 * Waits for fonts, images, animation frames, and optional bbox stability.
 */
export async function waitForLayoutStable(
  doc: Document,
  canvasRoot: HTMLElement,
  options: WaitForLayoutStableOptions = {}
): Promise<void> {
  const win = doc.defaultView;
  if (!win) {
    throw new Error("Iframe document has no defaultView");
  }

  const maxFrames = options.stabilityMaxFrames ?? 8;

  if (doc.fonts?.ready) {
    await doc.fonts.ready;
  }

  await waitForImages(doc, canvasRoot);
  await nextFrame(win);
  await nextFrame(win);
  await nextFrame(win);

  if (maxFrames <= 0) return;

  let previous = collectProbeKeys(canvasRoot);

  for (let i = 0; i < maxFrames; i++) {
    await nextFrame(win);
    const current = collectProbeKeys(canvasRoot);
    if (keysStable(previous, current)) {
      return;
    }
    previous = current;
  }
}

export function normalizeBbox(
  el: Element,
  canvasRoot: HTMLElement
): ArtboardBBox {
  const canvasRect = canvasRoot.getBoundingClientRect();
  const rect = el.getBoundingClientRect();

  return {
    x: rect.left - canvasRect.left,
    y: rect.top - canvasRect.top,
    width: rect.width,
    height: rect.height,
  };
}
