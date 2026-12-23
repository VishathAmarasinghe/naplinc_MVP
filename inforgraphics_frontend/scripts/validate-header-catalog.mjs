import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HEADERS_DIR = path.join(ROOT, "public", "templates", "headers");
const CATALOG_PATH = path.join(HEADERS_DIR, "catalog.json");
const HEX_IN_CSS = /#[0-9a-fA-F]{3,8}\b/g;

let errors = 0;

function fail(message) {
  console.error(`ERROR: ${message}`);
  errors += 1;
}

const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
const catalogIds = new Set(catalog.templates.map((t) => t.id));

for (const entry of catalog.templates) {
  const dir = path.join(HEADERS_DIR, entry.id);
  if (!fs.existsSync(dir)) {
    fail(`Missing template directory: ${entry.id}`);
    continue;
  }

  const manifestPath = path.join(dir, "manifest.json");
  const htmlPath = path.join(dir, "template.html");
  const cssPath = path.join(dir, "template.css");

  for (const file of [manifestPath, htmlPath, cssPath]) {
    if (!fs.existsSync(file)) {
      fail(`Missing file ${file}`);
    }
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (manifest.id !== entry.id) {
    fail(`Manifest id mismatch for ${entry.id}`);
  }

  for (const slot of manifest.slots.required) {
    if (!fs.readFileSync(htmlPath, "utf8").includes(`{{${slot}}}`)) {
      fail(`${entry.id}: missing placeholder {{${slot}}} in template.html`);
    }
  }

  const css = fs.readFileSync(cssPath, "utf8");
  const hexMatches = css.match(HEX_IN_CSS);
  if (hexMatches?.length) {
    fail(`${entry.id}: hardcoded hex in template.css: ${hexMatches.join(", ")}`);
  }
}

for (const dir of fs.readdirSync(HEADERS_DIR)) {
  const full = path.join(HEADERS_DIR, dir);
  if (!fs.statSync(full).isDirectory()) continue;
  if (!catalogIds.has(dir)) {
    fail(`Directory not in catalog: ${dir}`);
  }
}

if (catalog.templates.length < 50) {
  fail(`Expected at least 50 templates, found ${catalog.templates.length}`);
}

if (errors > 0) {
  console.error(`\nValidation failed with ${errors} error(s).`);
  process.exit(1);
}

console.log(`Validated ${catalog.templates.length} header templates successfully.`);
