import fs from "fs";
import path from "path";

const patternCache = new Map<string, Record<string, unknown>>();

function resolvePatternPath(patternId: string): string | null {
  const candidates = [
    path.join(__dirname, "../../../../agents/layoutCompiler/patterns", `${patternId}.json`),
    path.join(
      process.cwd(),
      "src/modules/agents/layoutCompiler/patterns",
      `${patternId}.json`
    ),
    path.join(
      process.cwd(),
      "dist/modules/agents/layoutCompiler/patterns",
      `${patternId}.json`
    ),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export function getLayoutPatternSpec(patternId: string): Record<string, unknown> | null {
  if (patternCache.has(patternId)) return patternCache.get(patternId)!;

  const filePath = resolvePatternPath(patternId);
  if (!filePath) return null;

  const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as Record<string, unknown>;
  patternCache.set(patternId, raw);
  return raw;
}
