import type { LayoutDocument } from "../../agents/layoutCompiler/types";
import {
  validateLayoutDocument,
  type ValidationResult,
} from "../validatorEngine";

export function validateMergedLayout(
  doc: LayoutDocument,
  iconPrefix?: string
): ValidationResult {
  return validateLayoutDocument({
    document: doc,
    mode: "full",
    context: { iconPrefix },
  });
}

/** @deprecated use ValidationResult.errors */
export function validateMergedLayoutErrors(
  doc: LayoutDocument,
  iconPrefix?: string
): string[] {
  const result = validateMergedLayout(doc, iconPrefix);
  return result.errors.map((e) => `${e.path}: ${e.message}`);
}
