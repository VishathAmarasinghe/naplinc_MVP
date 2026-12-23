import { z } from "zod";

const gridPlacementSchema = z.object({
  colStart: z.number().int().min(1),
  colSpan: z.number().int().min(1),
  rowStart: z.number().int().min(1),
  rowSpan: z.number().int().min(1),
});

const subgridSchema = z.object({
  columns: z.number().int().min(1),
  rows: z.number().int().min(1),
});

const layoutNodeSchema: z.ZodTypeAny = z.lazy(() =>
  z
    .object({
      id: z.string().min(1),
      type: z.enum(["stack", "section", "row", "column", "grid", "frame", "card", "component"]),
      sectionKey: z.string().optional(),
      grid: gridPlacementSchema.optional(),
      subgrid: subgridSchema.optional(),
      card: z.record(z.unknown()).optional(),
      component: z.record(z.unknown()).optional(),
      children: z.array(layoutNodeSchema).optional(),
    })
    .passthrough()
);

const layoutDesignSystemSchema = z.object({
  colorPresetId: z.string().min(1),
  colorPresetName: z.string().optional(),
  fontComboId: z.string().min(1),
  fontComboLabel: z.string().optional(),
  colors: z.object({
    background: z.string(),
    surface: z.string(),
    primary: z.string(),
    secondary: z.string(),
    accent: z.string(),
    textPrimary: z.string(),
    textSecondary: z.string(),
    border: z.string(),
    chart: z.array(z.string()),
  }),
  fonts: z.object({
    headingFontFamily: z.string().min(1),
    headingFontWeight: z.string().min(1),
    bodyFontFamily: z.string().min(1),
    bodyFontWeight: z.string().min(1),
  }),
});

export const layoutDocumentSchema = z.object({
  schemaVersion: z.literal(1),
  meta: z.object({
    title: z.string().min(1),
    canvasPreset: z.enum(["linkedin_1_1", "linkedin_4_5"]),
    designSystem: layoutDesignSystemSchema.optional(),
    storyArchetypeId: z.string().optional(),
    storyArchetypeLabel: z.string().optional(),
  }),
  canvas: z.object({
    widthPx: z.number().int().positive(),
    heightPx: z.number().int().positive(),
    safeArea: z.object({
      top: z.number(),
      right: z.number(),
      bottom: z.number(),
      left: z.number(),
    }),
    grid: z.object({
      columns: z.literal(12),
      rows: z.literal(24),
      gutter: z.number().int().positive(),
    }),
  }),
  root: layoutNodeSchema,
});

export const layoutFinalizeInputSchema = z.object({
  layoutDocument: z.record(z.unknown()),
  chatSummary: z.string().min(1).max(800),
});

export const FORBIDDEN_LAYOUT_DOC_KEYS = [
  "x",
  "y",
  "width",
  "height",
  "fontSize",
  "bbox",
] as const;

export function assertNoForbiddenPixelKeys(value: unknown, path = ""): string[] {
  const errors: string[] = [];
  if (value === null || typeof value !== "object") return errors;
  if (Array.isArray(value)) {
    value.forEach((item, i) => {
      errors.push(...assertNoForbiddenPixelKeys(item, `${path}[${i}]`));
    });
    return errors;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const keyPath = path ? `${path}.${key}` : key;
    if ((FORBIDDEN_LAYOUT_DOC_KEYS as readonly string[]).includes(key)) {
      errors.push(`Forbidden pixel key "${key}" at ${keyPath}`);
    }
    errors.push(...assertNoForbiddenPixelKeys(child, keyPath));
  }
  return errors;
}
