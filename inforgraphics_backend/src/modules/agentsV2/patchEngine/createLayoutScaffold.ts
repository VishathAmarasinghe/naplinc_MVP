import type { SemanticLayoutSpec } from "../shared/contracts/semanticLayoutSpec.schema";
import type { LayoutDocument } from "../../agents/layoutCompiler/types";

const CANVAS_PX: Record<string, { widthPx: number; heightPx: number }> = {
  linkedin_1_1: { widthPx: 1080, heightPx: 1080 },
  linkedin_4_5: { widthPx: 1080, heightPx: 1350 },
};

export function createLayoutScaffoldFromSpec(spec: SemanticLayoutSpec): LayoutDocument {
  const preset = spec.meta.canvasPreset;
  const px = CANVAS_PX[preset] ?? CANVAS_PX.linkedin_1_1;
  const title =
    spec.memorySentence.length > 80
      ? `${spec.memorySentence.slice(0, 77)}...`
      : spec.memorySentence;

  return {
    schemaVersion: 1,
    meta: {
      title,
      canvasPreset: preset,
      storyArchetypeId: spec.archetypeId,
    },
    canvas: {
      widthPx: px.widthPx,
      heightPx: px.heightPx,
      safeArea: { top: 48, right: 48, bottom: 48, left: 48 },
      grid: { columns: 12, rows: 24, gutter: 16 },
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
