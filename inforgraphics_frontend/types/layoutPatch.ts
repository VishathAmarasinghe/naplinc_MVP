export type InsertSectionPatch = {
  op: "insert_section";
  version: 1;
  target: string;
  section: Record<string, unknown>;
  meta?: Record<string, unknown>;
};

export type InsertComponentPatch = {
  op: "insert_component";
  version: 1;
  target: string;
  component: Record<string, unknown>;
  meta?: Record<string, unknown>;
};

export type UpdateNodePatch = {
  op: "update_node";
  version: 1;
  target: string;
  changes: Record<string, unknown>;
};

export type BatchPatch = {
  op: "batch";
  version: 1;
  patches: LayoutPatch[];
  meta?: Record<string, unknown>;
};

export type LayoutPatch =
  | InsertSectionPatch
  | InsertComponentPatch
  | UpdateNodePatch
  | BatchPatch;
