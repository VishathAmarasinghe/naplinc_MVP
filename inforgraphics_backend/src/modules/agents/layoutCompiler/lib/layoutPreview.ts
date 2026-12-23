import type { StrategistHandoff } from "../../contentStrategist/types";
import type { LayoutCompilerRunContext } from "../types";
import type { LayoutDocument } from "../types";
import type { LayoutNode } from "../types/layoutDocument.types";
import { findHandoffSection } from "./partPlan";
import { cloneLayoutDocument } from "./layoutScaffold";
import { injectPendingNestedIntoSection } from "./layoutMerge";

function findParentSectionIdForNested(
  handoff: StrategistHandoff,
  nestedId: string
): string | undefined {
  for (const section of handoff.sections) {
    if (section.nestedSections?.some((n: { id: string }) => n.id === nestedId)) {
      return section.id;
    }
  }
  return undefined;
}

function placeholderParentSection(
  sectionId: string,
  handoff: StrategistHandoff,
  nestedChildren: LayoutNode[]
): LayoutNode {
  const section = findHandoffSection(handoff, sectionId);
  const rowSpan = section?.rowSpanHint ?? 14;
  return {
    id: sectionId,
    type: "section",
    sectionKey: section?.sectionKey ?? sectionId,
    grid: { colStart: 1, colSpan: 12, rowStart: 1, rowSpan },
    subgrid: { columns: 12, rows: rowSpan },
    children: nestedChildren,
  };
}

/**
 * Client-facing layout: merges pending nested fragments under placeholder parent sections
 * so SSE patches are not empty while the root section part is still pending.
 */
export function layoutDocumentWithPendingPreview(
  ctx: LayoutCompilerRunContext
): LayoutDocument {
  const doc = cloneLayoutDocument(ctx.layoutDocument);
  const pendingIds = Object.keys(ctx.pendingNested);
  if (pendingIds.length === 0) {
    return doc;
  }

  const pendingByParent = new Map<string, LayoutNode[]>();
  for (const nestedId of pendingIds) {
    const parentId = findParentSectionIdForNested(ctx.handoff, nestedId);
    if (!parentId) continue;
    const list = pendingByParent.get(parentId) ?? [];
    list.push(ctx.pendingNested[nestedId]);
    pendingByParent.set(parentId, list);
  }

  for (const [parentId, nestedNodes] of pendingByParent) {
    const existing = doc.root.children?.find((c: LayoutNode) => c.id === parentId);
    if (existing) {
      let merged = existing;
      for (const node of nestedNodes) {
        merged = injectPendingNestedIntoSection(merged, [node.id], {
          [node.id]: node,
        });
      }
      const rootChildren: LayoutNode[] = doc.root.children ?? [];
      doc.root.children = rootChildren.map((child) =>
        child.id === parentId ? merged : child
      );
    } else {
      doc.root.children = doc.root.children ?? [];
      doc.root.children.push(
        placeholderParentSection(parentId, ctx.handoff, nestedNodes)
      );
    }
  }

  return doc;
}
