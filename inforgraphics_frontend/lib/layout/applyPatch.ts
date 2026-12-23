import type { LayoutDocument, LayoutNode } from "@/types/layoutDocument";
import type { LayoutPatch } from "@/types/layoutPatch";

function findNode(root: LayoutNode, id: string): LayoutNode | null {
  if (root.id === id) return root;
  for (const child of root.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

function upsertChild(parent: LayoutNode, node: LayoutNode): void {
  parent.children = parent.children ?? [];
  const idx = parent.children.findIndex((c) => c.id === node.id);
  if (idx >= 0) {
    parent.children[idx] = node;
  } else {
    parent.children.push(node);
  }
}

function insertSection(
  doc: LayoutDocument,
  patch: Extract<LayoutPatch, { op: "insert_section" }>
): void {
  const parent =
    patch.target === "root" ? doc.root : findNode(doc.root, patch.target);
  if (!parent) return;
  upsertChild(parent, patch.section as LayoutNode);
}

function insertComponent(
  doc: LayoutDocument,
  patch: Extract<LayoutPatch, { op: "insert_component" }>
): void {
  const parent =
    patch.target === "root" ? doc.root : findNode(doc.root, patch.target);
  if (!parent) return;
  upsertChild(parent, patch.component as LayoutNode);
}

function updateNode(
  doc: LayoutDocument,
  patch: Extract<LayoutPatch, { op: "update_node" }>
): void {
  const node = findNode(doc.root, patch.target);
  if (!node) return;
  Object.assign(node, patch.changes);
}

export function applyPatch(doc: LayoutDocument, patch: LayoutPatch): LayoutDocument {
  const next = JSON.parse(JSON.stringify(doc)) as LayoutDocument;

  if (patch.op === "batch") {
    for (const inner of patch.patches) {
      applyPatch(next, inner);
    }
    return next;
  }

  if (patch.op === "insert_section") insertSection(next, patch);
  if (patch.op === "insert_component") insertComponent(next, patch);
  if (patch.op === "update_node") updateNode(next, patch);

  return next;
}

export function asLayoutDocument(raw: Record<string, unknown>): LayoutDocument | null {
  if (
    typeof raw !== "object" ||
    raw === null ||
    !("root" in raw) ||
    !("canvas" in raw) ||
    !("meta" in raw)
  ) {
    return null;
  }
  return raw as unknown as LayoutDocument;
}
