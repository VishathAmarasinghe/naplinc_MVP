#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FOOTERS_DIR = path.join(ROOT, "public", "templates", "footers");
const CATALOG_PATH = path.join(FOOTERS_DIR, "catalog.json");
const HEX_IN_CSS = /#[0-9a-fA-F]{3,8}\b/g;

let errors = 0;

function fail(message) {
  console.error(`ERROR: ${message}`);
  errors += 1;
}

const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
const catalogIds = new Set(catalog.templates.map((t) => t.id));

if (catalog.templates.length < 30) {
  fail(`Expected at least 30 footer templates, found ${catalog.templates.length}`);
}

for (const group of ["A", "B", "C", "D", "E"]) {
  const count = catalog.templates.filter((t) => t.group === group).length;
  if (count === 0) fail(`Missing templates for group ${group}`);
}

for (const entry of catalog.templates) {
  if (!entry.closureIntent) fail(`${entry.id}: missing closureIntent`);
  if (!entry.selectionHints?.visualWeight) {
    fail(`${entry.id}: missing selectionHints.visualWeight`);
  }

  const dir = path.join(FOOTERS_DIR, entry.id);
  if (!fs.existsSync(dir)) {
    fail(`Missing template directory: ${entry.id}`);
    continue;
  }

  const manifestPath = path.join(dir, "manifest.json");
  const htmlPath = path.join(dir, "template.html");
  const cssPath = path.join(dir, "template.css");

  for (const file of [manifestPath, htmlPath, cssPath]) {
    if (!fs.existsSync(file)) fail(`Missing file ${file}`);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (manifest.id !== entry.id) {
    fail(`Manifest id mismatch for ${entry.id}`);
  }

  const html = fs.readFileSync(htmlPath, "utf8");
  if (!html.includes('data-section="footer"')) {
    fail(`${entry.id}: missing data-section="footer"`);
  }

  for (const slot of manifest.slots.required) {
    if (!html.includes(`{{${slot}}}`)) {
      fail(`${entry.id}: missing placeholder {{${slot}}} in template.html`);
    }
  }

  const css = fs.readFileSync(cssPath, "utf8");
  const hexMatches = css.match(HEX_IN_CSS);
  if (hexMatches?.length) {
    fail(`${entry.id}: hardcoded hex in template.css: ${hexMatches.join(", ")}`);
  }
}

for (const dir of fs.readdirSync(FOOTERS_DIR)) {
  const full = path.join(FOOTERS_DIR, dir);
  if (!fs.statSync(full).isDirectory()) continue;
  if (!catalogIds.has(dir)) fail(`Directory not in catalog: ${dir}`);
}

if (errors > 0) {
  console.error(`\nValidation failed with ${errors} error(s).`);
  process.exit(1);
}

const byGroup = catalog.templates.reduce((m, t) => {
  m[t.group] = (m[t.group] || 0) + 1;
  return m;
}, {});

console.log(
  `Validated footer catalog: ${catalog.templates.length} templates across groups A–E.`
);
console.log(`  By group: ${JSON.stringify(byGroup)}`);
