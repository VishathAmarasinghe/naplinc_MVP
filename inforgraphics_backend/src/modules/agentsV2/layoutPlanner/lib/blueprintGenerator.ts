import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type { SemanticLayoutSpec } from "../../shared/contracts/semanticLayoutSpec.schema";
import type { SpatialBlueprint } from "../schemas/spatialBlueprint.schema";
import type { SpatialDecisionsDraft } from "../schemas/spatialDecisionsDraft.schema";
import { spatialBlueprintSchema } from "../schemas/spatialBlueprint.schema";
import type { LayoutPlannerInput } from "../input/inputProcessor";
import { processLayoutPlannerInput } from "../input/inputProcessor";
import { buildFallbackSpatialDecisions } from "./fallbackFromBlueprint";
import { mergeWithSpecSections } from "./ruleEngine/mergeWithBlueprint";
import { planRootZones } from "./ruleEngine/planRootZones";
import { finalizeNestedZones, validateNestedZones } from "./ruleEngine/validateNestedZones";
import { validateBlueprint } from "./ruleEngine/validateBlueprint";
import { inferNestedZonesFromBlocks } from "./inferFromSpec";

export type GenerateSpatialBlueprintOptions = {
  llmDraft?: SpatialDecisionsDraft | null;
  plannedBy?: "llm" | "deterministic_fallback";
  /** Internal: prevent infinite retry when validation keeps failing. */
  _retried?: boolean;
};

export function generateSpatialBlueprint(
  input: LayoutPlannerInput,
  options: GenerateSpatialBlueprintOptions = {}
): SpatialBlueprint {
  const { semanticSpec } = input;
  const warnings: string[] = [];

  const draft =
    options.llmDraft ??
    buildFallbackSpatialDecisions(semanticSpec);

  const mergedSections = mergeWithSpecSections(semanticSpec, draft.sections);
  const rootPlacements = planRootZones(semanticSpec, mergedSections);
  const placementById = new Map(rootPlacements.map((p) => [p.sectionId, p]));

  const zones = mergedSections.map((sectionDraft) => {
    const placement = placementById.get(sectionDraft.sectionId)!;
    const specSection = semanticSpec.sections.find(
      (s) => s.id === sectionDraft.sectionId
    );

    let nestedZones = finalizeNestedZones(
      sectionDraft.nestedZones,
      placement.rowSpan
    );

    const nestedErrors = validateNestedZones(nestedZones, placement.rowSpan);
    if (nestedErrors.length > 0) {
      warnings.push(...nestedErrors);
      if (specSection) {
        nestedZones = finalizeNestedZones(
          inferNestedZonesFromBlocks(specSection, placement.rowSpan),
          placement.rowSpan
        );
      }
    }

    return {
      sectionId: sectionDraft.sectionId,
      sectionKey: sectionDraft.sectionId,
      priority: sectionDraft.priority,
      visualWeight: sectionDraft.visualWeight,
      scanBehavior: sectionDraft.scanBehavior,
      layoutPatternId: sectionDraft.layoutPatternId,
      rowStart: placement.rowStart,
      rowSpan: placement.rowSpan,
      rowEnd: placement.rowEnd,
      nestedZones,
    };
  });

  const rowBudgetSum = zones.reduce((s, z) => s + z.rowSpan, 0);
  const flowSteps =
    draft.flow.steps?.length ? draft.flow.steps : input.sectionOrder;

  const blueprint: SpatialBlueprint = {
    version: 1,
    canvas: { columns: 12, rows: 24 },
    canvasPreset: semanticSpec.meta.canvasPreset,
    archetypeId: semanticSpec.archetypeId,
    flow: {
      direction: "vertical",
      scanPattern: draft.flow.scanPattern ?? "top-down",
      steps: flowSteps,
    },
    meta: {
      plannedBy: options.plannedBy ?? (options.llmDraft ? "llm" : "deterministic_fallback"),
      rowBudgetSum,
      unusedRows: rowBudgetSum < 24 ? 24 - rowBudgetSum : undefined,
      warnings: warnings.length ? warnings : undefined,
    },
    zones,
  };

  const errors = validateBlueprint(blueprint);
  if (errors.length > 0 && !options._retried) {
    return generateSpatialBlueprint(input, {
      llmDraft: buildFallbackSpatialDecisions(semanticSpec),
      plannedBy: "deterministic_fallback",
      _retried: true,
    });
  }

  return spatialBlueprintSchema.parse(blueprint);
}

export function planLayoutFromSpec(
  spec: SemanticLayoutSpec,
  _route: IntentRoute,
  llmDraft?: SpatialDecisionsDraft | null
): SpatialBlueprint {
  const input = processLayoutPlannerInput(spec, _route);
  return generateSpatialBlueprint(input, {
    llmDraft,
    plannedBy: llmDraft ? "llm" : "deterministic_fallback",
  });
}
