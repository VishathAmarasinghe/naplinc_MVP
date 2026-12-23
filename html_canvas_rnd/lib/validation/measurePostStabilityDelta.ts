import type { DomSnapshot } from "@/lib/domSnapshot/types";
import { normalizeBbox } from "@/lib/htmlLayoutEngine/waitForLayoutStable";

/** Re-probe bboxes after a short delay to detect post-stabilization drift. */
export async function measurePostStabilityDelta(
  canvasRoot: HTMLElement,
  snapshot: DomSnapshot
): Promise<number> {
  const win = canvasRoot.ownerDocument.defaultView;

  await new Promise((r) => setTimeout(r, 150));
  if (win) {
    await new Promise<void>((resolve) => {
      win.requestAnimationFrame(() => resolve());
    });
    await new Promise<void>((resolve) => {
      win.requestAnimationFrame(() => resolve());
    });
  }

  let maxDelta = 0;
  for (const snap of snapshot.nodes) {
    const el = canvasRoot.querySelector(`[data-id="${snap.id}"]`);
    if (!el) continue;
    const later = normalizeBbox(el, canvasRoot);
    maxDelta = Math.max(
      maxDelta,
      Math.abs(snap.bbox.x - later.x),
      Math.abs(snap.bbox.y - later.y),
      Math.abs(snap.bbox.width - later.width),
      Math.abs(snap.bbox.height - later.height)
    );
  }

  return maxDelta;
}
