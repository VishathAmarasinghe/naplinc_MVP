import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIAGRAMS_DIR = path.join(ROOT, "public", "templates", "diagrams");
const CATALOG_PATH = path.join(DIAGRAMS_DIR, "catalog.json");
const HEX_IN_CSS = /#[0-9a-fA-F]{3,8}\b/g;
const REPEAT_BLOCK = /\{\{#(\w+)\}\}/g;
const MIN_TEMPLATES = 6;

let errors = 0;

function fail(message) {
  console.error(`ERROR: ${message}`);
  errors += 1;
}

const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
const catalogIds = new Set(catalog.templates.map((t) => t.id));

if (catalog.templates.length < MIN_TEMPLATES) {
  fail(`Expected at least ${MIN_TEMPLATES} templates, got ${catalog.templates.length}`);
}

for (const entry of catalog.templates) {
  const dir = path.join(DIAGRAMS_DIR, entry.id);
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

  const html = fs.readFileSync(htmlPath, "utf8");

  for (const slot of manifest.slots.required) {
    if (!html.includes(`{{${slot}}}`)) {
      fail(`${entry.id}: missing placeholder {{${slot}}} in template.html`);
    }
  }

  if (manifest.repeatable) {
    for (const repeatKey of Object.keys(manifest.repeatable)) {
      if (!html.includes(`{{#${repeatKey}}}`) || !html.includes(`{{/${repeatKey}}}`)) {
        fail(`${entry.id}: missing repeat block {{#${repeatKey}}}...{{/${repeatKey}}}`);
      }
    }
  }

  const repeatKeys = [...html.matchAll(REPEAT_BLOCK)].map((m) => m[1]);
  for (const key of repeatKeys) {
    if (manifest.repeatable?.[key]) continue;
    if (key === "segments" && manifest.computedFields?.includes("segments")) continue;
    if (key === "inputs" && manifest.repeatable?.inputs) continue;
    fail(`${entry.id}: repeat block {{#${key}}} not declared in manifest.repeatable`);
  }

  if (!html.includes('data-section="diagram"')) {
    fail(`${entry.id}: missing data-section="diagram"`);
  }

  if (!html.includes("data-diagram-type=")) {
    fail(`${entry.id}: missing data-diagram-type attribute`);
  }

  const css = fs.readFileSync(cssPath, "utf8");
  const hexMatches = css.match(HEX_IN_CSS);
  if (hexMatches?.length) {
    fail(`${entry.id}: hardcoded hex in template.css: ${hexMatches.join(", ")}`);
  }
}

for (const dir of fs.readdirSync(DIAGRAMS_DIR)) {
  const full = path.join(DIAGRAMS_DIR, dir);
  if (!fs.statSync(full).isDirectory()) continue;
  if (!catalogIds.has(dir)) {
    fail(`Directory not in catalog: ${dir}`);
  }
}

if (errors > 0) {
  console.error(`Validation failed with ${errors} error(s).`);
  process.exit(1);
}

console.log(`Validated ${catalog.templates.length} diagram templates successfully.`);
