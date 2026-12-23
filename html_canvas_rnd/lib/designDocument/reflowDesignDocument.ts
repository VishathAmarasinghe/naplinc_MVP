import type { CanvasPreset } from "@/lib/canvas/presets";
import { buildIframeSrcdoc, getCanvasRootId } from "@/lib/htmlLayoutEngine/buildIframeSrcdoc";
import { loadIframeSrcdoc } from "@/lib/htmlLayoutEngine/loadIframeSrcdoc";
import { waitForLayoutStable } from "@/lib/htmlLayoutEngine/waitForLayoutStable";
import { snapshotDom } from "@/lib/domSnapshot/snapshotDom";
import { probesFromSnapshot } from "@/lib/domSnapshot/probesFromSnapshot";
import type { DomSnapshot } from "@/lib/domSnapshot/types";
import type { DesignDocument } from "./types";
import { designDocumentToHtmlCss } from "./designDocumentToHtmlCss";
import { updateDesignDocumentLayoutFromSnapshot } from "./updateDesignDocumentLayoutFromSnapshot";

function createHiddenIframe(widthPx: number, heightPx: number): HTMLIFrameElement {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("title", "DesignDocument reflow sandbox");
  iframe.setAttribute("sandbox", "allow-same-origin allow-scripts");
  iframe.style.position = "fixed";
  iframe.style.left = "-10000px";
  iframe.style.top = "0";
  iframe.style.width = `${widthPx}px`;
  iframe.style.height = `${heightPx}px`;
  iframe.style.border = "none";
  iframe.style.visibility = "hidden";
  iframe.style.pointerEvents = "none";
  return iframe;
}

export type ReflowDesignDocumentResult = {
  html: string;
  css: string;
  snapshot: DomSnapshot;
  updatedDocument: DesignDocument;
  probes: ReturnType<typeof probesFromSnapshot>;
};

export async function reflowDesignDocument(
  document: DesignDocument,
  preset: CanvasPreset,
  options: { stabilityMaxFrames?: number } = {}
): Promise<ReflowDesignDocumentResult> {
  const { html, css } = designDocumentToHtmlCss(document);
  const iframe = createHiddenIframe(document.canvas.width, document.canvas.height);
  const srcdoc = buildIframeSrcdoc(html, css, preset);

  try {
    const doc = await loadIframeSrcdoc(iframe, srcdoc);
    const canvasRoot = doc.getElementById(getCanvasRootId());
    if (!canvasRoot) throw new Error(`Missing #${getCanvasRootId()} in reflow iframe`);

    await waitForLayoutStable(doc, canvasRoot, { stabilityMaxFrames: options.stabilityMaxFrames });

    const snapshot = snapshotDom({
      canvasRoot,
      preset,
      widthPx: document.canvas.width,
      heightPx: document.canvas.height,
    });
    const probes = probesFromSnapshot(snapshot);
    const updatedDocument = updateDesignDocumentLayoutFromSnapshot(document, snapshot);
    return { html, css, snapshot, updatedDocument, probes };
  } finally {
    iframe.remove();
  }
}

