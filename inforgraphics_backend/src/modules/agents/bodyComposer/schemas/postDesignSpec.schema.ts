import { z } from "zod";
import { canvasPresetSchema } from "../../../../types/canvas";
import { contentPlanSchema } from "../../contentStrategist/schemas/contentPlan.schema";

export const templateBookendSchema = z.object({
  source: z.literal("template"),
  templateId: z.string().min(1),
  slots: z.record(z.unknown()),
});

export const bodyCellSchema = z.object({
  cellId: z.string().min(1),
  registry: z.enum(["card", "html-diagram", "svg-diagram"]),
  templateId: z.string().min(1),
  slots: z.record(z.unknown()).optional(),
});

export const bodyRowSchema = z.object({
  rowId: z.string().min(1),
  layoutClass: z.string().min(1),
  cells: z.array(bodyCellSchema).min(1),
});

export const postDesignSpecSchema = z.object({
  schemaVersion: z.literal(2),
  preset: canvasPresetSchema,
  canvas: z.object({
    widthPx: z.number().int().positive(),
    heightPx: z.number().int().positive(),
  }),
  header: templateBookendSchema,
  body: z.object({
    html: z.string().min(1),
    css: z.string().min(1),
  }),
  bodyComposition: z
    .object({
      rows: z.array(bodyRowSchema),
    })
    .optional(),
  footer: templateBookendSchema,
  layoutRationale: z.string().min(1),
  chatSummary: z.string().min(1).max(800),
});

export type PostDesignSpec = z.infer<typeof postDesignSpecSchema>;

export const bodyComposerRunInputSchema = z.object({
  contentPlan: contentPlanSchema,
});

export type BodyComposerRunInput = z.infer<typeof bodyComposerRunInputSchema>;
