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

export function buildContentStrategistUserMessage(brief: Record<string, unknown>): string {
  return [
    "User brief (JSON). Execute the full strategist workflow and call finalize_strategist_handoff once when complete.",
    "",
    JSON.stringify(brief, null, 2),
  ].join("\n");
}
