import { z } from "zod";
import { tool } from "langchain";
import type { StrategyAgentDeps } from "../strategyToolContext";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import { designBlueprintSchema } from "../../shared/contracts/designBlueprint.schema";
import type { DesignBlueprint } from "../../shared/contracts/designBlueprint.schema";
import { normalizeDesignBlueprintInput } from "../services/blueprintNormalize";

export const updateDraftBlueprintInputSchema = z
  .object({
    title: z.string().optional(),
    intent: z.record(z.unknown()).optional(),
    narrativeFlow: z.array(z.string()).optional(),
    sections: z.array(z.record(z.unknown())).optional(),
    budget: z.record(z.unknown()).optional(),
    memorySentence: z.string().optional(),
    chatSummary: z.string().optional(),
  })
  .passthrough();

export function executeUpdateDraftBlueprint(
  raw: unknown,
  deps: StrategyAgentDeps
): { ok: boolean; blueprint?: DesignBlueprint; message: string; errors?: string[] } {
  const input = unwrapToolArgs<Record<string, unknown>>(raw);
  const existing = deps.toolContext.finalizedBlueprint
    ?? deps.toolContext.sessionDraftBlueprint
    ?? null;

  const base = existing
    ? { ...existing, ...input, sections: input.sections ?? existing.sections }
    : normalizeDesignBlueprintInput(
        { ...input, approval: { status: "draft", iterations: 0, userOverrides: [] } },
        deps.toolContext
      );

  const parsed = designBlueprintSchema.safeParse({
    ...base,
    approval: {
      status: "draft",
      iterations: (existing?.approval?.iterations ?? 0) + 1,
      userOverrides: existing?.approval?.userOverrides ?? [],
    },
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Blueprint validation failed.",
      errors: parsed.error.issues.map((i) => i.message),
    };
  }

  const blueprint = parsed.data;
  deps.toolContext.sessionDraftBlueprint = blueprint;
  deps.toolContext.emit({
    type: "blueprint.updated",
    blueprint,
  });

  return {
    ok: true,
    blueprint,
    message: "Draft blueprint updated.",
  };
}

export function createUpdateDraftBlueprintTool(deps: StrategyAgentDeps) {
  return tool(
    async (args: z.infer<typeof updateDraftBlueprintInputSchema>) =>
      JSON.stringify(executeUpdateDraftBlueprint(args, deps)),
    {
      name: "update_draft_blueprint",
      description:
        "Merge or replace the draft Design Blueprint (sections, narrativeFlow, intent, budget). Use after co-design changes. Keeps approval.status as draft.",
      schema: updateDraftBlueprintInputSchema,
    }
  );
}
