import type { LayoutNode } from "../../../agents/layoutCompiler/types/layoutDocument.types";
import type { SectionCompileJob } from "../input/planSectionCompileJobs";
import type { LayoutPatch } from "../../patchEngine/schemas/layoutPatch.schema";

export function sectionNodeToInsertPatch(
  sectionNode: LayoutNode,
  job?: Pick<SectionCompileJob, "kind" | "parentSectionId" | "sectionId" | "nestedBandId">
): LayoutPatch {
  if (job?.kind === "nested_section" && job.parentSectionId) {
    return {
      op: "insert_component",
      version: 1,
      target: job.parentSectionId,
      component: sectionNode as unknown as Record<string, unknown>,
      meta: { source: "spatialCompiler", nestedBandId: job.nestedBandId },
    };
  }

  return {
    op: "insert_section",
    version: 1,
    target: "root",
    section: sectionNode as unknown as Record<string, unknown>,
    meta: { source: "spatialCompiler" },
  };
}

export function mergeNestedChildrenIntoSection(
  sectionNode: LayoutNode,
  nestedNodes: LayoutNode[]
): LayoutNode {
  const children = [...(sectionNode.children ?? [])];
  for (const nested of nestedNodes) {
    const toAdd = nested.type === "section" ? (nested.children ?? []) : [nested];
    for (const child of toAdd) {
      if (!children.some((c) => c.id === child.id)) {
        children.push(child);
      }
    }
  }
  return { ...sectionNode, children };
}
