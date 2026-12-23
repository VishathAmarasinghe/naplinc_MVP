import type { LayoutDocument } from "../../agents/layoutCompiler/types";
import type { LayoutNode } from "../../agents/layoutCompiler/types/layoutDocument.types";
import type { LayoutPatch } from "./schemas/layoutPatch.schema";

function findNode(root: LayoutNode, id: string): LayoutNode | null {
  if (root.id === id) return root;
  for (const child of root.children ?? []) {
    const found = findNode(child as LayoutNode, id);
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

function insertSection(doc: LayoutDocument, patch: Extract<LayoutPatch, { op: "insert_section" }>) {
  const parent = patch.target === "root" ? doc.root : findNode(doc.root, patch.target);
  if (!parent) return;
  const section = patch.section as LayoutNode;
  upsertChild(parent, section);
}

function insertComponent(doc: LayoutDocument, patch: Extract<LayoutPatch, { op: "insert_component" }>) {
  const parent = patch.target === "root" ? doc.root : findNode(doc.root, patch.target);
  if (!parent) return;
  const node = patch.component as LayoutNode;
  upsertChild(parent, node);
}

function updateNode(doc: LayoutDocument, patch: Extract<LayoutPatch, { op: "update_node" }>) {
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

export function mergePatches(
  doc: LayoutDocument,
  patches: LayoutPatch[]
): LayoutDocument {
  return patches.reduce((acc, patch) => applyPatch(acc, patch), doc);
}
