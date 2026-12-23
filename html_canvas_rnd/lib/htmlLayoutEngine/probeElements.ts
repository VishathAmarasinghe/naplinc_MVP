import { snapshotDom } from "@/lib/domSnapshot/snapshotDom";
import { probesFromSnapshot } from "@/lib/domSnapshot/probesFromSnapshot";
import type { CanvasPreset } from "@/lib/canvas/presets";
import type { NormalizedElementProbe } from "./types";

/** @deprecated Prefer `snapshotDom` — kept for post-stability bbox checks */
export function probeElementsWithDataId(
  canvasRoot: HTMLElement,
  preset: CanvasPreset = "linkedin_1_1",
  widthPx = 1080,
  heightPx = 1080
): NormalizedElementProbe[] {
  const snapshot = snapshotDom({
    canvasRoot,
    preset,
    widthPx,
    heightPx,
  });
  return probesFromSnapshot(snapshot);
}
