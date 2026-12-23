import { z } from "zod";
import { tool } from "langchain";
import type { StrategyAgentDeps } from "../strategyToolContext";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import type { BlueprintSection } from "../../shared/contracts/designBlueprint.schema";
import {
  blueprintComponentSchema,
  blueprintDensityTargetSchema,
  blueprintPrioritySchema,
  blueprintSectionRoleSchema,
  visualPatternSchema,
} from "../../shared/contracts/designBlueprint.schema";

export const emitBlueprintSectionDraftInputSchema = z.object({
  section: z.object({
    id: z.string().min(1),
    role: blueprintSectionRoleSchema.optional(),
    purpose: z.string().optional(),
    visualPattern: visualPatternSchema.optional(),
    priority: blueprintPrioritySchema.optional(),
    densityTarget: blueprintDensityTargetSchema.optional(),
    canvasHeightPct: z.number().optional(),
    components: z.array(blueprintComponentSchema).optional(),
    layoutRules: z.array(z.string()).optional(),
    constraints: z
      .object({
        maxLines: z.number().optional(),
        maxItems: z.number().optional(),
        mustInclude: z.array(z.string()).optional(),
        mustAvoid: z.array(z.string()).optional(),
      })
      .optional(),
    visualIntent: z
      .object({
        focus: z
          .enum(["single_point", "balanced", "hierarchical", "split"])
          .optional(),
        readingFlow: z
          .enum(["top_down", "left_right", "z_pattern"])
          .optional(),
      })
      .optional(),
  }),
});

export function executeEmitBlueprintSectionDraft(
  raw: unknown,
  deps: StrategyAgentDeps
) {
  const input = unwrapToolArgs<z.infer<typeof emitBlueprintSectionDraftInputSchema>>(
    raw
  );
  const section = input.section as Partial<BlueprintSection> & { id: string };
  deps.toolContext.draftBlueprintSections[section.id] = {
    ...deps.toolContext.draftBlueprintSections[section.id],
    ...section,
  };

  deps.toolContext.emit({
    type: "blueprint.section.draft",
    sectionId: section.id,
    section: deps.toolContext.draftBlueprintSections[section.id]!,
  });

  return {
    ok: true,
    sectionId: section.id,
    message: "Blueprint section draft streamed.",
  };
}

export function createEmitBlueprintSectionDraftTool(deps: StrategyAgentDeps) {
  return tool(
    async (args: z.infer<typeof emitBlueprintSectionDraftInputSchema>) =>
      JSON.stringify(executeEmitBlueprintSectionDraft(args, deps)),
    {
      name: "emit_blueprint_section_draft",
      description:
        "Stream one section of the Design Blueprint before finalize. Call once per section with visualPattern, components, layoutRules, and constraints.",
      schema: emitBlueprintSectionDraftInputSchema,
    }
  );
}
