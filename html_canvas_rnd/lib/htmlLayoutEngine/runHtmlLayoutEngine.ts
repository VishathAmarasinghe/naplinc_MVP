import { getCanvasSize } from "@/lib/canvas/presets";
import { buildIframeSrcdoc, getCanvasRootId } from "./buildIframeSrcdoc";
import { loadIframeSrcdoc } from "./loadIframeSrcdoc";
import { snapshotDom } from "@/lib/domSnapshot/snapshotDom";
import { probesFromSnapshot } from "@/lib/domSnapshot/probesFromSnapshot";
import { buildSceneGraphFromSnapshot } from "@/lib/sceneGraph/buildSceneGraph";
import { exportDesignDocumentFromSnapshot } from "@/lib/designDocument";
import { reflowDesignDocument } from "@/lib/designDocument";
import { measurePostStabilityDelta } from "@/lib/validation/measurePostStabilityDelta";
import { runPipelineValidation } from "@/lib/validation/runPipelineValidation";
import { runRoundtripValidation } from "@/lib/validation/runRoundtripValidation";
import type {
  HtmlLayoutEngineOptions,
  HtmlLayoutInput,
  HtmlLayoutResult,
} from "./types";
import { waitForLayoutStable } from "./waitForLayoutStable";

function createHiddenIframe(widthPx: number, heightPx: number): HTMLIFrameElement {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("title", "HTML layout engine sandbox");
  iframe.setAttribute(
    "sandbox",
    "allow-same-origin allow-scripts"
  );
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

/**
 * Module 2 — renders HTML/CSS in a hidden iframe at preset artboard size.
 */
export async function runHtmlLayoutEngine(
  input: HtmlLayoutInput,
  options: HtmlLayoutEngineOptions = {}
): Promise<HtmlLayoutResult> {
  const { widthPx, heightPx } = getCanvasSize(input.preset);
  const startedAt = performance.now();
  const iframe = createHiddenIframe(widthPx, heightPx);
  const srcdoc = buildIframeSrcdoc(input.html, input.css, input.preset);

  try {
    const doc = await loadIframeSrcdoc(iframe, srcdoc);

    const canvasRoot = doc.getElementById(getCanvasRootId());
    if (!canvasRoot) {
      throw new Error(`Missing #${getCanvasRootId()} in iframe document`);
    }

    await waitForLayoutStable(doc, canvasRoot, {
      stabilityMaxFrames: options.stabilityMaxFrames,
      stabilityEpsilonPx: options.stabilityEpsilonPx,
    });

    const stabilizedAt = performance.now();
    const stabilizationMs = stabilizedAt - startedAt;

    const snapshot = snapshotDom({
      canvasRoot,
      preset: input.preset,
      widthPx,
      heightPx,
      stabilizationMs,
    });
    const probes = probesFromSnapshot(snapshot);
    const sceneGraph = buildSceneGraphFromSnapshot(snapshot);
    const designDocument = exportDesignDocumentFromSnapshot(snapshot);
    const designDocumentRoundtrip = await reflowDesignDocument(designDocument, input.preset, {
      stabilityMaxFrames: options.stabilityMaxFrames,
    });
    const designDocumentRoundtripValidationReport = runRoundtripValidation({
      baseline: snapshot,
      roundtrip: designDocumentRoundtrip.snapshot,
    });

    const postStabilityDeltaPx = await measurePostStabilityDelta(
      canvasRoot,
      snapshot
    );
    const validationReport = runPipelineValidation({
      snapshot,
      sceneGraph,
      postStabilityDeltaPx,
    });

    return {
      preset: input.preset,
      widthPx,
      heightPx,
      iframe,
      canvasRoot,
      document: doc,
      stabilizedAt,
      stabilizationMs,
      snapshot,
      sceneGraph,
      designDocument,
      designDocumentRoundtrip: {
        html: designDocumentRoundtrip.html,
        css: designDocumentRoundtrip.css,
        snapshot: designDocumentRoundtrip.snapshot,
        updatedDocument: designDocumentRoundtrip.updatedDocument,
        validationReport: designDocumentRoundtripValidationReport,
      },
      probes,
      postStabilityDeltaPx,
      validationReport,
    };
  } catch (error) {
    iframe.remove();
    throw error;
  }
}

export function disposeHtmlLayoutResult(result: HtmlLayoutResult | null): void {
  result?.iframe.remove();
}
