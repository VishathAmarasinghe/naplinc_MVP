import type { StrategistHandoff } from "../../contentStrategist/types";
import type { LayoutCompilerRunContext } from "../types";
import type { LlmLayoutPart } from "./partPlan";
import { findHandoffNested, findHandoffSection } from "./partPlan";
import { layoutDocumentSummary } from "./layoutMerge";
import { buildPartPlaybook } from "./partPlaybook";

function twoIdBlock(part: LlmLayoutPart): string {
  const sectionNodeId = part.nestedSectionId ?? part.sectionId;
  return [
    "SUBMIT — two different IDs:",
    `  submit_part_layout.partId  = "${part.partId}"  (copy exactly, including prefix)`,
    `  sectionNode.id            = "${sectionNodeId}"`,
  ].join("\n");
}

export function buildPartTaskMessage(
  part: LlmLayoutPart,
  handoff: StrategistHandoff,
  ctx: LayoutCompilerRunContext,
  retryErrors?: string[]
): string {
  const section = findHandoffSection(handoff, part.sectionId);
  const sectionNodeId = part.nestedSectionId ?? part.sectionId;
  const lines: string[] = [
    `Build layout part: ${part.partId}`,
    part.label,
    "",
    twoIdBlock(part),
    "",
    buildPartPlaybook(part),
    "",
    "Rules:",
    "- Call get_part_brief first, then submit_part_layout when ready.",
    "- Build ONLY this part — do not output the full document.",
    "- Preserve every block content string verbatim from the handoff.",
    "- Stat card children use rows 1–4 inside each card; nested band uses parent-relative rows.",
    "",
    `Canvas: ${handoff.canvasPreset}, root stack 12×24.`,
    `Layout so far: ${layoutDocumentSummary(ctx.layoutDocument)}.`,
    `Completed parts: ${ctx.completedPartIds.join(", ") || "(none)"}.`,
  ];

  if (ctx.resolvedIcons) {
    lines.push(
      "",
      "Icons (pre-resolved — do not call resolve_handoff_icons):",
      JSON.stringify(ctx.resolvedIcons.icons, null, 2),
      `Prefix: ${ctx.resolvedIcons.prefix}`
    );
  } else {
    lines.push("", "Call resolve_handoff_icons once before submit if icons are not listed here.");
  }

  if (part.kind === "nested_section" && section && part.nestedSectionId) {
    const nested = findHandoffNested(section, part.nestedSectionId);
    lines.push(
      "",
      `Part kind: nested_section inside parent "${part.parentSectionId}".`,
      `Nested sectionNode.grid on parent subgrid: rows ${part.rowStart}–${part.rowStart + part.rowSpan - 1} (parent has ${part.parentRowSpan} rows).`,
      `Nested subgrid.rows = ${part.rowSpan}. KPI cards inside nested use rows 1–4 only.`,
      "",
      "Nested handoff slice:",
      JSON.stringify(nested ?? {}, null, 2)
    );
  } else if (section) {
    const pendingNested = (section.nestedSections ?? [])
      .map((n: { id: string }) => n.id)
      .filter((id: string) => ctx.pendingNested[id]);
    lines.push(
      "",
      `Part kind: root_section at canvas rows ${part.rowStart}–${part.rowStart + part.rowSpan - 1}.`,
      `sectionNode.id must be "${sectionNodeId}". subgrid.rows = ${part.rowSpan}.`,
      pendingNested.length > 0
        ? `Pending nested (include as children by id): ${pendingNested.join(", ")}.`
        : "Include title/subtitle/text blocks; nested KPI rows were built in earlier parts if applicable.",
      "",
      "Section handoff slice:",
      JSON.stringify(
        {
          ...section,
          nestedSections: section.nestedSections?.map((n: { id: string }) => ({
            ...n,
            note:
              ctx.pendingNested[n.id] != null
                ? "Already built — include this id in sectionNode.children."
                : undefined,
          })),
        },
        null,
        2
      )
    );
  }

  if (handoff.compilerGuidance) {
    lines.push("", "Compiler guidance:", JSON.stringify(handoff.compilerGuidance, null, 2));
  }

  if (retryErrors?.length) {
    lines.push(
      "",
      "Previous submit failed — fix before submit_part_layout:",
      ...retryErrors.map((e) => `- ${e}`)
    );
  }

  lines.push("", twoIdBlock(part));

  return lines.join("\n");
}
