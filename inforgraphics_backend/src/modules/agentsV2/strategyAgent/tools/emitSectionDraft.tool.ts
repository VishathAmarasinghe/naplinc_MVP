import { z } from "zod";
import { tool } from "langchain";
import type { StrategyAgentDeps } from "../strategyToolContext";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import type { PartialSection } from "../../shared/contracts/semanticLayoutSpec.schema";

export const emitSectionDraftInputSchema = z.object({
  section: z.object({
    id: z.string().min(1),
    purpose: z.string().optional(),
    narrativeRole: z
      .enum(["hook", "proof", "insight", "closure"])
      .optional(),
    rowSpanHint: z.number().optional(),
    blocks: z.array(z.record(z.unknown())).optional(),
    notesForAgent2: z.string().optional(),
  }),
});

export function executeEmitSectionDraft(raw: unknown, deps: StrategyAgentDeps) {
  const input = unwrapToolArgs<z.infer<typeof emitSectionDraftInputSchema>>(raw);
  const section = input.section as PartialSection;
  deps.toolContext.draftSections[section.id] = {
    ...deps.toolContext.draftSections[section.id],
    ...section,
  };
  deps.toolContext.emit({
    type: "section.draft",
    sectionId: section.id,
    section: deps.toolContext.draftSections[section.id]!,
  });
  return {
    ok: true,
    sectionId: section.id,
    message: "Section draft streamed.",
  };
}

export function createEmitSectionDraftTool(deps: StrategyAgentDeps) {
  return tool(
    async (args: z.infer<typeof emitSectionDraftInputSchema>) =>
      JSON.stringify(executeEmitSectionDraft(args, deps)),
    {
      name: "emit_section_draft",
      description:
        "Stream a partial section to the client as you build content. Call once per section before finalize.",
      schema: emitSectionDraftInputSchema,
    }
  );
}
