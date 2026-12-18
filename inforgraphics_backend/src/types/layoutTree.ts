import { z } from "zod";

export const compiledNodeSchema = z.object({
  id: z.string(),
  sectionId: z.string().optional(),
  blockId: z.string().optional(),
  kind: z.enum(["text", "icon", "shape", "image", "arrow", "container"]),
  bbox: z.object({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
  }),
  styles: z.record(z.unknown()),
  renderPayload: z.object({
    text: z.string().optional(),
    role: z.string().optional(),
  }),
});

export const compiledLayoutSchema = z.object({
  schemaVersion: z.literal(1),
  canvasPreset: z.enum(["linkedin_1_1", "linkedin_4_5"]),
  widthPx: z.number(),
  heightPx: z.number(),
  nodes: z.array(compiledNodeSchema),
  warnings: z.array(z.string()),
});

export type CompiledNode = z.infer<typeof compiledNodeSchema>;
export type CompiledLayout = z.infer<typeof compiledLayoutSchema>;
