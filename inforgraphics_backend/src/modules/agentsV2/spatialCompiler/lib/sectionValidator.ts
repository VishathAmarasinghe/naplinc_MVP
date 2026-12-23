import type { LayoutNode } from "../../../agents/layoutCompiler/types/layoutDocument.types";
import type { SectionCompilePayload } from "../input/planSectionCompileJobs";
import { normalizeSectionGridForValidation } from "./sectionPlacement";
import {
  validateLayoutDocument,
  autoRecoverSection,
  errorsForRetry,
  type ValidationResult,
} from "../../validatorEngine";

export type SectionValidationResult = ValidationResult;

export function validateSectionLayoutNode(
  sectionNode: LayoutNode,
  payload: SectionCompilePayload
): SectionValidationResult {
  const localNode = normalizeSectionGridForValidation(sectionNode);
  return validateLayoutDocument({
    document: localNode,
    mode: "section",
    context: {
      sectionId: payload.sectionId,
      subgrid: payload.subgrid,
      iconPrefix: payload.designIntent.iconTheme ?? "material-symbols",
      layoutPatternId: payload.layoutPatternId,
    },
  });
}

export function validateAndRecoverSection(
  sectionNode: LayoutNode,
  payload: SectionCompilePayload
): { node: LayoutNode; validation: ValidationResult; recovered: boolean } {
  let node = normalizeSectionGridForValidation(sectionNode);
  let validation = validateSectionLayoutNode(node, payload);

  if (!validation.valid) {
    const recovered = autoRecoverSection(node, {
      subgrid: payload.subgrid,
      iconPrefix: payload.designIntent.iconTheme,
      layoutPatternId: payload.layoutPatternId,
      sectionId: payload.sectionId,
    });
    node = recovered.node;
    validation = validateSectionLayoutNode(node, payload);
    if (recovered.appliedFixes.length > 0 && validation.valid) {
      return { node, validation, recovered: true };
    }
  }

  return { node, validation, recovered: false };
}

export { errorsForRetry };
