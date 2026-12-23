import fs from "fs";
import {
  resolveLayoutCompilerPartCorePath,
  resolveLayoutCompilerPartEpisodePath,
  resolveLayoutCompilerPromptPath,
} from "../lib/paths";

let cachedPrompt: string | null = null;
let cachedPartCore: string | null = null;
let cachedPartEpisode: string | null = null;

export function loadLayoutCompilerSystemPrompt(): string {
  if (cachedPrompt) return cachedPrompt;
  const filePath = resolveLayoutCompilerPromptPath();
  cachedPrompt = fs.readFileSync(filePath, "utf8").trim();
  return cachedPrompt;
}

export function loadLayoutCompilerPartCorePrompt(): string {
  if (cachedPartCore) return cachedPartCore;
  const filePath = resolveLayoutCompilerPartCorePath();
  cachedPartCore = fs.readFileSync(filePath, "utf8").trim();
  return cachedPartCore;
}

export function loadLayoutCompilerPartEpisodePrompt(): string {
  if (cachedPartEpisode) return cachedPartEpisode;
  const filePath = resolveLayoutCompilerPartEpisodePath();
  cachedPartEpisode = fs.readFileSync(filePath, "utf8").trim();
  return cachedPartEpisode;
}

/** Slim prompt for per-part episodes (avoids resending the full 400-line system doc each part). */
export function loadLayoutCompilerPartSystemPrompt(): string {
  return `${loadLayoutCompilerPartCorePrompt()}\n\n---\n\n${loadLayoutCompilerPartEpisodePrompt()}`;
}

export function clearLayoutCompilerPromptCache(): void {
  cachedPrompt = null;
  cachedPartCore = null;
  cachedPartEpisode = null;
}

export function buildLayoutCompilerUserMessage(handoff: Record<string, unknown>): string {
  return [
    "Strategist Handoff Package (JSON).",
    "You are the spatial designer: decide visual zones, eye flow, spacing, and hierarchy first — then express as LayoutDocument.",
    "Read compilerGuidance, sectionPurpose, rowBudgetRationale, notesForAgent2, and blockPurpose before placing any grid.",
    "Preserve every block content string verbatim.",
    "",
    JSON.stringify(handoff, null, 2),
  ].join("\n");
}
