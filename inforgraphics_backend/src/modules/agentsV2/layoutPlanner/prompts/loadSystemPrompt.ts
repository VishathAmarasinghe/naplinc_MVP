import fs from "fs";
import path from "path";
import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type { SemanticLayoutSpec } from "../../shared/contracts/semanticLayoutSpec.schema";

let cachedPrompt: string | null = null;

function resolvePromptPath(): string {
  return path.join(__dirname, "layoutPlanner.system.md");
}

export function loadLayoutPlannerSystemPrompt(): string {
  if (cachedPrompt) return cachedPrompt;
  cachedPrompt = fs.readFileSync(resolvePromptPath(), "utf8").trim();
  return cachedPrompt;
}

export function buildLayoutPlannerSystemPrompt(
  spec: SemanticLayoutSpec,
  route: IntentRoute
): string {
  return [
    loadLayoutPlannerSystemPrompt(),
    "",
    "---",
    "",
    "# SEMANTIC SPEC",
    JSON.stringify(spec, null, 2),
    "",
    "# INTENT ROUTE (style hints only — sections come from semantic spec)",
    JSON.stringify(
      {
        archetypeId: route.archetypeId,
        archetypeLabel: route.archetypeLabel,
        guidance: route.guidance,
      },
      null,
      2
    ),
  ].join("\n");
}

export function buildLayoutPlannerUserMessage(): string {
  return [
    "Plan spatial zoning for this infographic.",
    "Use emit_zone_draft per section, then finalize_spatial_blueprint.",
  ].join("\n");
}
