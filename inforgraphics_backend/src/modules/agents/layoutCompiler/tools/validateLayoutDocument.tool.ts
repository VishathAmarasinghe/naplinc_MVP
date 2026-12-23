import { z } from "zod";
import { tool } from "langchain";
import type { LayoutCompilerDeps } from "../deps";
import { MAX_LAYOUT_VALIDATE_ATTEMPTS } from "../types";
import { unwrapToolArgs } from "../lib/unwrapToolArgs";
import { validateLayoutDocumentFull } from "../lib/validateLayoutDocument";

export function executeValidateLayoutDocument(
  rawArgs: unknown,
  deps: LayoutCompilerDeps
): {
  ok: boolean;
  errors: string[];
  warnings: string[];
  attempt: number;
  maxAttempts: number;
  stopRetrying?: boolean;
} {
  deps.runContext.validateAttempts += 1;
  const attempt = deps.runContext.validateAttempts;
  const maxAttempts = MAX_LAYOUT_VALIDATE_ATTEMPTS;

  const args = unwrapToolArgs<{ layoutDocument: unknown }>(rawArgs);
  const iconPrefix = deps.runContext.handoff.iconCollectionLock.prefix;
  const result = validateLayoutDocumentFull(args.layoutDocument, iconPrefix);

  if (attempt >= maxAttempts && !result.ok) {
    return {
      ...result,
      attempt,
      maxAttempts,
      stopRetrying: true,
    };
  }

  return { ...result, attempt, maxAttempts };
}

export function createValidateLayoutDocumentTool(deps: LayoutCompilerDeps) {
  return tool(
    async (args: { layoutDocument: Record<string, unknown> }) =>
      JSON.stringify(executeValidateLayoutDocument(args, deps)),
    {
      name: "validate_layout_document",
      description:
        "Validate LayoutDocument JSON: schema, grid bounds, overlaps, icon prefix. Pass the current merged document from get_part_brief context or after submit_part_layout.",
      schema: z.object({
        layoutDocument: z.record(z.unknown()),
      }),
    }
  );
}
