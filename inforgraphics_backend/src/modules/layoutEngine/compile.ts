import { getCanvasSpec } from "../../config/canvasPresets";
import type { CanvasPreset } from "../../types/canvas";
import type { ContentPlan } from "../../types/contentPlan";
import type {
  LegacyContentPlan,
  ContentSection as LegacyContentSection,
} from "../../types/legacyContentPlan";

function isLegacyContentPlan(
  plan: ContentPlan | LegacyContentPlan
): plan is LegacyContentPlan {
  return (
    typeof plan === "object" &&
    plan !== null &&
    "schemaVersion" in plan &&
    plan.schemaVersion === 1 &&
    Array.isArray(plan.sections) &&
    plan.sections.length > 0 &&
    "blocks" in plan.sections[0]
  );
}
import type { CompiledLayout } from "../../types/layoutTree";
import { getSectionRowWeight, renderSectionArchetype } from "./archetypes";

export type CompileInput = {
  contentPlan: ContentPlan;
  sectionOrder: string[];
  canvasPreset: CanvasPreset;
};

function orderSections(
  plan: LegacyContentPlan,
  sectionOrder: string[]
): LegacyContentSection[] {
  const byId = new Map(plan.sections.map((s) => [s.id, s]));
  const ordered: LegacyContentSection[] = [];
  for (const id of sectionOrder) {
    const section = byId.get(id);
    if (section) ordered.push(section);
  }
  for (const section of plan.sections) {
    if (!sectionOrder.includes(section.id)) ordered.push(section);
  }
  return ordered;
}

export function compileLayout(input: CompileInput): CompiledLayout {
  const spec = getCanvasSpec(input.canvasPreset);
  const warnings: string[] = [];

  if (!isLegacyContentPlan(input.contentPlan)) {
    return {
      schemaVersion: 1,
      canvasPreset: input.canvasPreset,
      widthPx: spec.widthPx,
      heightPx: spec.heightPx,
      nodes: [],
      warnings: [
        "ContentPlan v2 uses the agents iframe pipeline; legacy grid recompile is not available.",
      ],
    };
  }

  const sections = orderSections(input.contentPlan, input.sectionOrder);

  const contentLeft = spec.safeArea.left;
  const contentTop = spec.safeArea.top;
  const contentWidth = spec.widthPx - spec.safeArea.left - spec.safeArea.right;
  const contentHeight = spec.heightPx - spec.safeArea.top - spec.safeArea.bottom;

  const totalWeight = sections.reduce((sum, s) => sum + getSectionRowWeight(s.type), 0) || 1;
  const globalRows = spec.globalGrid.rows;
  const rowPx = contentHeight / globalRows;

  let currentRow = 0;
  const nodes = [];

  for (const section of sections) {
    const weight = getSectionRowWeight(section.type);
    const rowSpan = Math.max(3, Math.round((weight / totalWeight) * globalRows));
    const sectionHeight = rowSpan * rowPx;
    const sectionY = contentTop + currentRow * rowPx;

    const sectionNodes = renderSectionArchetype(
      section,
      {
        x: contentLeft,
        y: sectionY,
        width: contentWidth,
        height: sectionHeight,
      },
      warnings
    );

    nodes.push(...sectionNodes);
    currentRow += rowSpan;
  }

  if (sections.length === 0) {
    warnings.push("No sections to compile");
    const legacyPlan = input.contentPlan as LegacyContentPlan;
    nodes.push({
      id: "stub-title",
      kind: "text" as const,
      bbox: {
        x: contentLeft,
        y: contentTop + 40,
        width: contentWidth,
        height: 80,
      },
      styles: { fontSize: 36, fontWeight: 700, textAlign: "center", color: "#6044D2" },
      renderPayload: {
        text: legacyPlan.title || "Untitled infographic",
        role: "title",
      },
    });
  }

  return {
    schemaVersion: 1,
    canvasPreset: input.canvasPreset,
    widthPx: spec.widthPx,
    heightPx: spec.heightPx,
    nodes,
    warnings,
  };
}
