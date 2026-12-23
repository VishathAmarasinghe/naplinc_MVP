import type { LayoutNode } from "../types/layoutDocument.types";
import type { LayoutDocument } from "../types";
import { cloneLayoutDocument } from "./layoutScaffold";

function findRootSection(doc: LayoutDocument, sectionId: string): LayoutNode | undefined {
  return doc.root.children?.find((c: LayoutNode) => c.id === sectionId);
}

export function mergeRootSection(
  doc: LayoutDocument,
  sectionNode: LayoutNode
): LayoutDocument {
  const next = cloneLayoutDocument(doc);
  next.root.children = next.root.children ?? [];
  const idx = next.root.children.findIndex((c: LayoutNode) => c.id === sectionNode.id);
  if (idx >= 0) {
    next.root.children[idx] = sectionNode;
  } else {
    next.root.children.push(sectionNode);
  }
  return next;
}

export function mergeNestedIntoParent(
  doc: LayoutDocument,
  parentSectionId: string,
  nestedNode: LayoutNode
): LayoutDocument {
  const next = cloneLayoutDocument(doc);
  const parent = findRootSection(next, parentSectionId);
  if (!parent) {
    return next;
  }
  parent.children = parent.children ?? [];
  const idx = parent.children.findIndex((c) => c.id === nestedNode.id);
  if (idx >= 0) {
    parent.children[idx] = nestedNode;
  } else {
    parent.children.push(nestedNode);
  }
  return next;
}

export function injectPendingNestedIntoSection(
  sectionNode: LayoutNode,
  nestedIds: string[],
  pending: Record<string, LayoutNode>
): LayoutNode {
  const children = [...(sectionNode.children ?? [])];
  for (const nestedId of nestedIds) {
    const pendingNode = pending[nestedId];
    if (!pendingNode) continue;
    const idx = children.findIndex((c) => c.id === nestedId);
    if (idx >= 0) {
      children[idx] = pendingNode;
    } else {
      children.push(pendingNode);
    }
  }
  return { ...sectionNode, children };
}

export function layoutDocumentSummary(doc: LayoutDocument): string {
  const sections =
    doc.root.children?.map((s: LayoutNode) => {
      const nested = s.children?.map((c: LayoutNode) => c.id).join(", ") ?? "";
      return `${s.id}@${s.grid?.rowStart ?? "?"}r (${nested || "no nested"})`;
    }) ?? [];
  return sections.length > 0 ? sections.join(" | ") : "empty root stack";
}
