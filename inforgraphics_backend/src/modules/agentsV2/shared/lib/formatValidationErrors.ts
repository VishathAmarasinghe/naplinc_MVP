import type { ZodIssue } from "zod";

export function formatValidationErrors(issues: ZodIssue[]): string[] {
  return issues.map((issue) => {
    const path = issue.path.length ? issue.path.join(".") : "(root)";
    return `${path}: ${issue.message}`;
  });
}

export const FINALIZE_KPI_EXAMPLE = `KPI block example: { "type": "kpi", "value": "3×", "label": "Faster builds" }`;
