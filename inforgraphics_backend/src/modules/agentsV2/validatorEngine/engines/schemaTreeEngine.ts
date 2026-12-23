import {
  assertNoForbiddenPixelKeys,
  layoutDocumentSchema,
} from "../../../agents/layoutCompiler/schemas/layoutDocument.schema";
import type { LayoutDocument } from "../../../agents/layoutCompiler/types";
import type { LayoutNode } from "../../../agents/layoutCompiler/types/layoutDocument.types";
import type { ValidationError } from "../types";

export function validateSchemaTree(
  doc: unknown,
  mode: "section" | "full"
): ValidationError[] {
  const errors: ValidationError[] = [];

  for (const msg of assertNoForbiddenPixelKeys(doc)) {
    errors.push({
      code: "SCHEMA_INVALID",
      path: "root",
      message: msg,
      severity: "critical",
    });
  }

  if (mode === "full") {
    const parsed = layoutDocumentSchema.safeParse(doc);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({
          code: "SCHEMA_INVALID",
          path: issue.path.join(".") || "root",
          message: issue.message,
          severity: "critical",
        });
      }
      return errors;
    }

    const layout = parsed.data as LayoutDocument;
    if (!layout.meta.designSystem) {
      errors.push({
        code: "DESIGN_SYSTEM_MISSING",
        path: "meta.designSystem",
        message: "Design system metadata is missing",
        severity: "warning",
      });
    }
    validateNodeTree(layout.root, "root", errors);
    return errors;
  }

  const section = doc as LayoutNode;
  if (section.type !== "section") {
    errors.push({
      code: "INVALID_NODE_TREE",
      path: section.id ?? "section",
      message: "Section mode requires root node type section",
      severity: "critical",
    });
  }
  validateNodeTree(section, section.id ?? "section", errors);
  return errors;
}

function validateNodeTree(node: LayoutNode, path: string, errors: ValidationError[]): void {
  if (node.type === "component" && node.children?.length) {
    errors.push({
      code: "INVALID_NODE_TREE",
      path,
      message: "component cannot have children",
      severity: "critical",
    });
  }

  if (node.type === "stack") {
    for (const child of node.children ?? []) {
      if (child.type !== "section" && child.type !== "stack") {
        errors.push({
          code: "INVALID_NODE_TREE",
          path: `root/${child.id}`,
          message: "root stack direct children must be sections",
          severity: "critical",
        });
      }
    }
  }

  if (node.type === "card" || node.type === "frame") {
    for (const child of node.children ?? []) {
      if (child.type !== "component") {
        errors.push({
          code: "INVALID_NODE_TREE",
          path: `${path}/${child.id}`,
          message: "card children must be components",
          severity: "critical",
        });
      }
    }
  }

  if (!node.id?.trim()) {
    errors.push({
      code: "MISSING_FIELD",
      path,
      message: "node missing id",
      severity: "critical",
    });
  }

  for (const child of node.children ?? []) {
    validateNodeTree(child, `${path}/${child.id}`, errors);
  }
}
