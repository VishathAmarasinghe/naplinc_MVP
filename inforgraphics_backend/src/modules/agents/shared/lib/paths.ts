import fs from "fs";
import path from "path";

const BACKEND_ROOT = process.cwd();
const REPO_ROOT = path.resolve(BACKEND_ROOT, "..");

export function resolveRepoPath(...segments: string[]): string {
  return path.join(REPO_ROOT, ...segments);
}

export function resolveTemplateCatalogPath(
  section: "headers" | "footers" | "cards" | "diagrams" | "svg-diagrams"
): string {
  const candidates = [
    resolveRepoPath(
      `inforgraphics_frontend/public/templates/${section}/catalog.json`
    ),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(`Template catalog not found for section: ${section}`);
}
