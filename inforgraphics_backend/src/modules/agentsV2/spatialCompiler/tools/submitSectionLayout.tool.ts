import { z } from "zod";
import { tool } from "langchain";
import { env } from "../../../../config/env";
import type { SectionCompilerAgentDeps } from "../agent/sectionCompilerToolContext";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import { sanitizeLayoutNode } from "../../../agents/layoutCompiler/lib/sanitizeLayoutNode";
import { validateSectionLayoutNode } from "../lib/sectionValidator";
import { sectionNodeToInsertPatch } from "../lib/patchFromSection";

export const submitSectionLayoutInputSchema = z.object({
  partId: z.string().min(1),
  sectionNode: z.record(z.unknown()),
});

export function createSubmitSectionLayoutTool(deps: SectionCompilerAgentDeps) {
  return tool(
    async (args: z.infer<typeof submitSectionLayoutInputSchema>) => {
      const input = unwrapToolArgs<z.infer<typeof submitSectionLayoutInputSchema>>(args);
      const { payload } = deps.toolContext;
      deps.toolContext.submitAttempts += 1;
      const attempt = deps.toolContext.submitAttempts;
      const maxAttempts = env.MAX_SECTION_COMPILE_RETRIES + 1;

      if (input.partId !== payload.partId) {
        return JSON.stringify({
          ok: false,
          errors: [`partId must be exactly "${payload.partId}"`],
          attempt,
          maxAttempts,
        });
      }

      const sectionNode = sanitizeLayoutNode(input.sectionNode);
      const validation = validateSectionLayoutNode(sectionNode, payload);
      if (!validation.valid) {
        deps.toolContext.lastValidationErrors = validation.errors.map(
          (e) => `${e.path}: ${e.message}`
        );
        return JSON.stringify({
          ok: false,
          errors: validation.errors,
          warnings: validation.warnings,
          fixes: validation.fixes,
          attempt,
          maxAttempts,
          stopRetrying: attempt >= maxAttempts,
        });
      }

      deps.toolContext.submittedSectionNode = sectionNode;
      const patch = sectionNodeToInsertPatch(sectionNode);
      deps.toolContext.pendingPatches.push(patch);

      return JSON.stringify({
        ok: true,
        partId: payload.partId,
        sectionId: payload.sectionId,
        validation,
      });
    },
    {
      name: "submit_section_layout",
      description:
        "Submit the final section layout node. Must use exact partId from get_section_task and pass validation.",
      schema: submitSectionLayoutInputSchema,
    }
  );
}
