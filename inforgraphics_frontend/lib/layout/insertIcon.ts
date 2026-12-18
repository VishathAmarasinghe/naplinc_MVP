import { resolveCardFrame } from "@/lib/cards/resolveCard";
import type { IconDefinition } from "@/types/iconStyles";
import type { LayoutDocument, LayoutNode } from "@/types/layoutDocument";

function findInsertTarget(root: LayoutNode): LayoutNode | null {
  const walk = (node: LayoutNode): LayoutNode | null => {
    if (
      (node.type === "frame" || node.type === "card") &&
      node.id.startsWith("stat-")
    ) {
      return node;
    }
    if (node.type === "section" && node.sectionKey === "stats") {
      const firstCard = (node.children ?? []).find(
        (c) => c.type === "frame" || c.type === "card"
      );
      if (firstCard) return firstCard;
      return node;
    }
    for (const child of node.children ?? []) {
      const hit = walk(child);
      if (hit) return hit;
    }
    return null;
  };

  const stats = walk(root);
  if (stats) return stats;

  const hero = (root.children ?? []).find(
    (c) => c.type === "section" && c.sectionKey === "hero"
  );
  if (hero) return hero;

  return (root.children ?? []).find((c) => c.type === "section") ?? null;
}

export function insertIconIntoLayoutDocument(
  doc: LayoutDocument,
  icon: IconDefinition
): LayoutDocument {
  const target = findInsertTarget(doc.root);
  if (!target) {
    return doc;
  }

  const id = `icon-${icon.prefix}-${icon.name}-${Date.now()}`;
  const resolved = resolveCardFrame(target);
  const subCols = resolved?.subgrid.columns ?? target.subgrid?.columns ?? 4;
  const subRows = resolved?.subgrid.rows ?? target.subgrid?.rows ?? 4;
  const iconNode: LayoutNode = {
    id,
    type: "component",
    grid: {
      colStart: Math.max(1, Math.floor(subCols / 2)),
      colSpan: Math.min(2, subCols),
      rowStart: 1,
      rowSpan: Math.min(2, subRows),
    },
    component: {
      kind: "icon",
      icon: {
        prefix: icon.prefix,
        name: icon.name,
        color: icon.color,
      },
    },
  };

  const patchNode = (node: LayoutNode): LayoutNode => {
    if (node.id === target.id) {
      return {
        ...node,
        children: [...(node.children ?? []), iconNode],
      };
    }
    if (!node.children?.length) {
      return node;
    }
    return {
      ...node,
      children: node.children.map(patchNode),
    };
  };

  return {
    ...doc,
    root: patchNode(doc.root),
  };
}
