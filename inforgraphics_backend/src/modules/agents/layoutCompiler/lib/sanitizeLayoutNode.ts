import type { LayoutNode } from "../types/layoutDocument.types";

const HANDOFF_ONLY_KEYS = new Set([
  "sectionPurpose",
  "rowBudgetRationale",
  "notesForAgent2",
  "narrativeRole",
  "blockPurpose",
  "supportsMemorySentence",
  "note",
]);

function stripNode(node: LayoutNode): LayoutNode {
  const out: LayoutNode = {
    id: node.id,
    type: node.type,
  };
  if (node.sectionKey != null) out.sectionKey = node.sectionKey;
  if (node.grid != null) out.grid = { ...node.grid };
  if (node.subgrid != null) out.subgrid = { ...node.subgrid };
  if (node.card != null) out.card = node.card;
  if (node.component != null) out.component = node.component;
  if (node.children?.length) {
    out.children = node.children.map((c) => stripNode(c));
  }
  return out;
}

/** Removes handoff metadata fields the LLM sometimes copies into layout nodes. */
export function sanitizeLayoutNode(raw: Record<string, unknown>): LayoutNode {
  const clone = { ...raw };
  for (const key of HANDOFF_ONLY_KEYS) {
    delete clone[key];
  }
  if (Array.isArray(clone.children)) {
    clone.children = (clone.children as Record<string, unknown>[]).map((child) => {
      const c = { ...child };
      for (const key of HANDOFF_ONLY_KEYS) {
        delete c[key];
      }
      return c;
    });
  }
  return stripNode(clone as unknown as LayoutNode);
}
