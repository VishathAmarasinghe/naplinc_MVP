import fs from "fs";
import path from "path";

/** Backend package root (`inforgraphics_backend`). */
const BACKEND_ROOT = process.cwd();
const REPO_ROOT = path.resolve(BACKEND_ROOT, "..");

export function resolveRepoPath(...segments: string[]): string {
  return path.join(REPO_ROOT, ...segments);
}

export function resolveBackendPath(...segments: string[]): string {
  return path.join(BACKEND_ROOT, ...segments);
}

export function resolveContentStrategistPromptPath(): string {
  const candidates = [
    path.join(__dirname, "../prompts/contentStrategist.system.md"),
    resolveBackendPath(
      "src/modules/agents/contentStrategist/prompts/contentStrategist.system.md"
    ),
    resolveRepoPath("docs/infographics/agents/AGENT1_CONTENT_STRATEGIST_PROMPT.md"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    `Content strategist system prompt not found. Tried:\n${candidates.join("\n")}`
  );
}

export function resolveColorPresetsPath(): string {
  const candidates = [
    resolveRepoPath("inforgraphics_frontend/public/color_presets.json"),
    resolveBackendPath("data/color_presets.json"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error("color_presets.json not found");
}

export function resolveFontCombosPath(): string {
  const candidates = [
    resolveRepoPath("inforgraphics_frontend/public/font_combos.json"),
    resolveBackendPath("data/font_combos.json"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error("font_combos.json not found");
}
