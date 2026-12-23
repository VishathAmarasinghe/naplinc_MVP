import { z } from "zod";
import { tool } from "langchain";
import type { SectionCompilerAgentDeps } from "../agent/sectionCompilerToolContext";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import { sanitizeLayoutNode } from "../../../agents/layoutCompiler/lib/sanitizeLayoutNode";
import { validateSectionLayoutNode } from "../lib/sectionValidator";

export const validateSectionLayoutInputSchema = z.object({
  sectionNode: z.record(z.unknown()),
});

export function createValidateSectionLayoutTool(deps: SectionCompilerAgentDeps) {
  return tool(
    async (args: z.infer<typeof validateSectionLayoutInputSchema>) => {
      const input = unwrapToolArgs<z.infer<typeof validateSectionLayoutInputSchema>>(args);
      const sectionNode = sanitizeLayoutNode(input.sectionNode);
      const result = validateSectionLayoutNode(sectionNode, deps.toolContext.payload);
      deps.toolContext.lastValidationErrors = result.errors.map(
        (e) => `${e.path}: ${e.message}`
      );
      return JSON.stringify(result);
    },
    {
      name: "validate_section_layout",
      description: "Validate a partial or complete section node against subgrid and stat-card rules.",
      schema: validateSectionLayoutInputSchema,
    }
  );
}
