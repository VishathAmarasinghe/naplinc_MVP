import fs from "fs";
import { resolveContentStrategistPromptPath } from "../lib/paths";

let cachedPrompt: string | null = null;

/**
 * Loads the full Agent 1 system prompt from `contentStrategist.system.md`.
 */
export function loadContentStrategistSystemPrompt(): string {
  if (cachedPrompt) return cachedPrompt;
  const filePath = resolveContentStrategistPromptPath();
  cachedPrompt = fs.readFileSync(filePath, "utf8").trim();
  return cachedPrompt;
}

export function clearContentStrategistPromptCache(): void {
  cachedPrompt = null;
}

import { routeBrief } from "../lib/briefRouter";
import type { UserBrief } from "../types";

export function buildContentStrategistUserMessage(brief: Record<string, unknown>): string {
  const parsed = brief as UserBrief;
  const route = routeBrief(parsed);
  return [
    "User brief (JSON). Call get_canvas_context, then route_brief. Build a ContentPlan (schemaVersion 2) with layoutIntent per section — no HTML.",
    "",
    "Pre-routed hint (route_brief will confirm):",
    JSON.stringify(
      {
        structureHints: route.structureHints,
        suggestedBodySectionCount: route.suggestedBodySectionCount,
        paletteCategory: route.paletteCategory,
        fontCategory: route.fontCategory,
        suggestedColorPresetId: route.suggestedColorPresetId,
        suggestedFontComboId: route.suggestedFontComboId,
        guidance: route.guidance,
      },
      null,
      2
    ),
    "",
    JSON.stringify(brief, null, 2),
  ].join("\n");
}
