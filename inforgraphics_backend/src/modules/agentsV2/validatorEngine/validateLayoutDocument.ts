import type { LayoutDocument } from "../../agents/layoutCompiler/types";
import type { LayoutNode } from "../../agents/layoutCompiler/types/layoutDocument.types";
import { validateCollisions } from "./engines/collisionEngine";
import { validateComponentContracts } from "./engines/componentContractEngine";
import { validateGridConstraints } from "./engines/gridConstraintEngine";
import { validateIcons } from "./engines/iconValidationEngine";
import { validateSchemaTree } from "./engines/schemaTreeEngine";
import { suggestFixes } from "./fix/suggestFixes";
import type {
  ValidateLayoutDocumentInput,
  ValidationError,
  ValidationResult,
} from "./types";

function wrapSection(section: LayoutNode, subgrid: { columns: number; rows: number }): LayoutNode {
  return {
    id: "root",
    type: "stack",
    subgrid,
    children: [section],
  };
}

export function validateLayoutDocument(input: ValidateLayoutDocumentInput): ValidationResult {
  const { document, mode, context = {} } = input;
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  if (context.sectionId && mode === "section") {
    const section = document as LayoutNode;
    if (section.id !== context.sectionId) {
      errors.push({
        code: "SECTION_ID_MISMATCH",
        path: section.id,
        message: `expected section id "${context.sectionId}", got "${section.id}"`,
        severity: "critical",
      });
    }
  }

  errors.push(...validateSchemaTree(document, mode));

  let root: LayoutNode;
  let maxRootRows = 24;

  if (mode === "full") {
    const layout = document as LayoutDocument;
    root = layout.root;
    maxRootRows = layout.canvas?.grid?.rows ?? 24;
  } else {
    const subgrid = context.subgrid ?? { columns: 12, rows: 24 };
    root = wrapSection(document as LayoutNode, subgrid);
    maxRootRows = subgrid.rows;
  }

  const grid = validateGridConstraints(root, {
    maxRootRows,
    iconPrefix: context.iconPrefix ?? null,
  });
  errors.push(...grid.errors);
  warnings.push(...grid.warnings);

  errors.push(...validateCollisions(root));
  errors.push(...validateIcons(root, context.iconPrefix));
  errors.push(...validateComponentContracts(root, context.layoutPatternId));

  const fixes = suggestFixes(errors);

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    fixes,
  };
}
