import fs from "fs";
import path from "path";
import type { SectionCompilePayload } from "../input/planSectionCompileJobs";

let cachedPrompt: string | null = null;

function resolvePromptPath(): string {
  return path.join(__dirname, "sectionCompiler.system.md");
}

export function loadSectionCompilerSystemPrompt(): string {
  if (cachedPrompt) return cachedPrompt;
  cachedPrompt = fs.readFileSync(resolvePromptPath(), "utf8").trim();
  return cachedPrompt;
}

export function buildSectionCompilerSystemPrompt(payload: SectionCompilePayload): string {
  return [
    loadSectionCompilerSystemPrompt(),
    "",
    "---",
    "",
    "# SECTION TASK (read-only context)",
    JSON.stringify(
      {
        partId: payload.partId,
        sectionId: payload.sectionId,
        layoutPatternId: payload.layoutPatternId,
        subgrid: payload.subgrid,
        rootPlacement: payload.rootPlacement,
        nestedZones: payload.nestedZones,
        blockCount: payload.blocks.length,
        retryErrors: payload.retryErrors,
      },
      null,
      2
    ),
  ].join("\n");
}

export function buildSectionCompilerUserMessage(): string {
  return [
    "Compile this section.",
    "Flow: get_section_task → (optional knowledge tools) → build section tree → validate_section_layout → submit_section_layout.",
  ].join("\n");
}
