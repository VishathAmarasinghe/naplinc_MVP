import type { LlmLayoutPart } from "./partPlan";

/**
 * Maps common LLM mistakes (section id vs orchestrator part id) to the active partId.
 */
export function normalizeSubmitPartId(
  submitted: string,
  part: LlmLayoutPart
): string {
  const trimmed = submitted.trim();
  if (trimmed === part.partId) return part.partId;

  if (part.kind === "nested_section" && part.nestedSectionId) {
    if (trimmed === part.nestedSectionId) return part.partId;
    if (trimmed === `nested:${part.nestedSectionId}`) return part.partId;
  }

  if (part.kind === "root_section") {
    if (trimmed === part.sectionId) return part.partId;
    if (trimmed === `section:${part.sectionId}`) return part.partId;
  }

  return trimmed;
}

export function partIdMismatchMessage(
  submitted: string,
  part: LlmLayoutPart
): string {
  const sectionNodeId = part.nestedSectionId ?? part.sectionId;
  return [
    `submit_part_layout.partId must be exactly "${part.partId}" (got "${submitted}").`,
    `partId is the orchestrator episode key (includes nested: or section: prefix).`,
    `sectionNode.id must be "${sectionNodeId}" — that is a different field.`,
  ].join(" ");
}
