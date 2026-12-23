import fs from "fs";
import path from "path";

const REPO_ROOT = path.resolve(process.cwd(), "..");

export function resolveTemplatesRoot(): string {
  const root = path.join(
    REPO_ROOT,
    "inforgraphics_frontend/public/templates"
  );
  if (!fs.existsSync(root)) {
    throw new Error(`Templates root not found: ${root}`);
  }
  return root;
}

export function resolveTemplateDir(
  section: "cards" | "headers" | "footers" | "diagrams",
  templateId: string
): string {
  return path.join(resolveTemplatesRoot(), section, templateId);
}

export function readTemplateFile(filePath: string): string {
  return fs.readFileSync(filePath, "utf-8");
}
