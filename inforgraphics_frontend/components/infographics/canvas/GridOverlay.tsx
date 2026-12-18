"use client";

import { contentBoxToPercent } from "@/lib/layout/contentBox";
import { useLayoutSessionStore } from "@/stores/layoutSessionStore";

/** Neutral grid lines only — no fill, no theme tint on the canvas background. */
const GRID_LINE_COLOR = "rgba(15, 23, 42, 0.12)";

/**
 * Line-only grid (no cell fills). Renders above the canvas background and below
 * layout content so the palette background stays fully visible.
 */
export function GridOverlay() {
  const renderDocument = useLayoutSessionStore((s) => s.renderDocument);
  const cols = useLayoutSessionStore((s) => s.layoutDocument.canvas.grid.columns);
  const rows = useLayoutSessionStore((s) => s.layoutDocument.canvas.grid.rows);

  if (!renderDocument) return null;

  const inset = contentBoxToPercent(
    renderDocument.canvas.contentBox,
    renderDocument.canvas.widthPx,
    renderDocument.canvas.heightPx
  );

  const colStep = 100 / cols;
  const rowStep = 100 / rows;

  return (
    <div
      className="infographic-grid-overlay pointer-events-none absolute z-[1]"
      aria-hidden
      style={{
        left: `${inset.left}%`,
        top: `${inset.top}%`,
        width: `${inset.width}%`,
        height: `${inset.height}%`,
        backgroundColor: "transparent",
        backgroundImage: [
          `linear-gradient(to right, ${GRID_LINE_COLOR} 1px, transparent 1px)`,
          `linear-gradient(to bottom, ${GRID_LINE_COLOR} 1px, transparent 1px)`,
        ].join(", "),
        backgroundSize: `${colStep}% ${rowStep}%`,
      }}
    />
  );
}
