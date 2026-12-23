import fs from "fs";
import path from "path";

const BACKEND_ROOT = process.cwd();
const REPO_ROOT = path.resolve(BACKEND_ROOT, "..");

export function resolveRepoPath(...segments: string[]): string {
  return path.join(REPO_ROOT, ...segments);
}

export function resolveLayoutCompilerPromptPath(): string {
  const candidates = [
    path.join(__dirname, "../prompts/layoutCompiler.system.md"),
    path.join(
      BACKEND_ROOT,
      "src/modules/agents/layoutCompiler/prompts/layoutCompiler.system.md"
    ),
    resolveRepoPath("docs/infographics/agents/AGENT2_LAYOUT_COMPILER_PROMPT.md"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    `Layout compiler system prompt not found. Tried:\n${candidates.join("\n")}`
  );
}

export function resolveLayoutCompilerPartCorePath(): string {
  const candidates = [
    path.join(__dirname, "../prompts/layoutCompiler.partCore.md"),
    path.join(
      BACKEND_ROOT,
      "src/modules/agents/layoutCompiler/prompts/layoutCompiler.partCore.md"
    ),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    `Layout compiler part core prompt not found. Tried:\n${candidates.join("\n")}`
  );
}

export function resolveLayoutCompilerPartEpisodePath(): string {
  const candidates = [
    path.join(__dirname, "../prompts/layoutCompiler.partEpisode.md"),
    path.join(
      BACKEND_ROOT,
      "src/modules/agents/layoutCompiler/prompts/layoutCompiler.partEpisode.md"
    ),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    `Layout compiler part episode prompt not found. Tried:\n${candidates.join("\n")}`
  );
}

export function resolveLayoutFixturePath(name: string): string {
  const candidates = [
    path.join(__dirname, `../${name}`),
    path.join(BACKEND_ROOT, `src/modules/agents/layoutCompiler/${name}`),
    resolveRepoPath(`inforgraphics_frontend/public/fixtures/${name}`),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`Layout fixture not found: ${name}`);
}

export const PATTERN_TEMPLATE_FILES: Record<string, string> = {
  hero_title_subtitle: "patterns/hero_title_subtitle.json",
  hero_title_subtitle_stats: "patterns/hero_title_subtitle_stats.json",
  stats_row_cards: "patterns/stats_row_cards.json",
  features_row_icons: "patterns/features_row_icons.json",
  syllabus_list: "patterns/syllabus_list.json",
  comparison_two_column: "patterns/comparison_two_column.json",
  footer_body: "patterns/footer_body.json",
};
