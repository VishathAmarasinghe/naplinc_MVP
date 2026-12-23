import { z } from "zod";

export const insertSectionPatchSchema = z.object({
  op: z.literal("insert_section"),
  version: z.literal(1),
  target: z.string().min(1),
  section: z.record(z.unknown()),
  meta: z.record(z.unknown()).optional(),
});

export const insertComponentPatchSchema = z.object({
  op: z.literal("insert_component"),
  version: z.literal(1),
  target: z.string().min(1),
  component: z.record(z.unknown()),
});

export const updateNodePatchSchema = z.object({
  op: z.literal("update_node"),
  version: z.literal(1),
  target: z.string().min(1),
  changes: z.record(z.unknown()),
});

export type InsertSectionPatch = z.infer<typeof insertSectionPatchSchema>;
export type InsertComponentPatch = z.infer<typeof insertComponentPatchSchema> & {
  meta?: Record<string, unknown>;
};
export type UpdateNodePatch = z.infer<typeof updateNodePatchSchema>;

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

export const layoutPatchSchema: z.ZodType<LayoutPatch> = z.union([
  insertSectionPatchSchema,
  insertComponentPatchSchema,
  updateNodePatchSchema,
  z.object({
    op: z.literal("batch"),
    version: z.literal(1),
    patches: z.array(z.lazy(() => layoutPatchSchema)),
    meta: z.record(z.unknown()).optional(),
  }),
]);
