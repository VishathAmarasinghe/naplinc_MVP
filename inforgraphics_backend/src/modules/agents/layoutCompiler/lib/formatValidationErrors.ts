import type { z } from "zod";

const FIX_HINTS: Array<{ match: RegExp; hint: string }> = [
  {
    match: /root|component.*root/i,
    hint: "root.children must be section nodes only — no components directly under root.",
  },
  {
    match: /overlap/i,
    hint: "Adjust grid placements so sibling nodes do not overlap within the same parent subgrid.",
  },
  {
    match: /icon prefix/i,
    hint: "Every icon.prefix must equal handoff.iconCollectionLock.prefix.",
  },
  {
    match: /exceeds parent/i,
    hint: "Ensure colStart+colSpan-1 and rowStart+rowSpan-1 fit inside parent subgrid dimensions.",
  },
];

export function formatLayoutValidationErrors(issues: z.ZodIssue[]): string[] {
  return issues.map((issue) => {
    const path = issue.path.join(".") || "root";
    let line = `${path}: ${issue.message}`;
    for (const { match, hint } of FIX_HINTS) {
      if (match.test(path) || match.test(issue.message)) {
        line += ` — Fix: ${hint}`;
        break;
      }
    }
    return line;
  });
}

export const FINALIZE_LAYOUT_EXAMPLE = `LayoutDocument must include schemaVersion 1, meta, canvas (1080×1080 for linkedin_1_1), root stack with subgrid 12×24, and section children with 1-based grid placements. Stat cards: icon rows 1–2, value row 3, label row 4. Call validate_layout_document before finalize_layout_document.`;
