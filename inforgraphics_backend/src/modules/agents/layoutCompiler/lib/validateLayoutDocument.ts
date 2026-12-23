import {
  assertNoForbiddenPixelKeys,
  layoutDocumentSchema,
} from "../schemas/layoutDocument.schema";
import type { LayoutDocument } from "../types/layoutDocument.types";
import { validateLayoutDocumentGrid } from "./gridConstraints";

export type FullLayoutValidationResult = {
  ok: boolean;
  errors: string[];
  warnings: string[];
};

export function validateLayoutDocumentFull(
  doc: unknown,
  iconPrefix?: string
): FullLayoutValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  errors.push(...assertNoForbiddenPixelKeys(doc));

  const parsed = layoutDocumentSchema.safeParse(doc);
  if (!parsed.success) {
    errors.push(
      ...parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`)
    );
    return { ok: false, errors, warnings };
  }

  const layout = parsed.data as LayoutDocument;
  const grid = validateLayoutDocumentGrid(layout.root, {
    iconPrefix,
    maxRootRows: layout.canvas.grid.rows,
  });
  errors.push(...grid.errors);
  warnings.push(...grid.warnings);

  return { ok: errors.length === 0, errors, warnings };
}
