import type { StrategistHandoff } from "../../contentStrategist/types";
import type { LayoutDocument } from "../types";

const CANVAS_PX: Record<string, { widthPx: number; heightPx: number }> = {
  linkedin_1_1: { widthPx: 1080, heightPx: 1080 },
  linkedin_4_5: { widthPx: 1080, heightPx: 1350 },
};

export function createLayoutScaffold(handoff: StrategistHandoff): LayoutDocument {
  const preset = handoff.canvasPreset;
  const px = CANVAS_PX[preset] ?? CANVAS_PX.linkedin_1_1;

  return {
    schemaVersion: 1,
    meta: {
      title: handoff.title,
      canvasPreset: preset,
    },
    canvas: {
      widthPx: px.widthPx,
      heightPx: px.heightPx,
      safeArea: handoff.globalGridPlan.safeArea,
      grid: {
        columns: 12 as const,
        rows: 24 as const,
        gutter: handoff.globalGridPlan.gutter,
      },
    },
    root: {
      id: "root",
      type: "stack",
      subgrid: { columns: 12, rows: 24 },
      children: [],
    },
  };
}

export function cloneLayoutDocument(doc: LayoutDocument): LayoutDocument {
  return JSON.parse(JSON.stringify(doc)) as LayoutDocument;
}
