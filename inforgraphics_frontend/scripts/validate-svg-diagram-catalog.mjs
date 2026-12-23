#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CATALOG_PATH = path.join(
  ROOT,
  "public/templates/svg-diagrams/catalog.json"
);
const ASSETS_DIR = path.join(ROOT, "public/templates/svg-diagrams/assets");
const SAMPLES_PATH = path.join(
  ROOT,
  "lib/templates/svgDiagrams/generatedSampleSlots.json"
);
const REGISTRY_PATH = path.join(
  ROOT,
  "../diagram_svgs/svg_registry.json"
);

const EXPECTED_TYPES = [
  "sequence",
  "funnel",
  "timeline-vertical",
  "cycle",
  "chronology",
  "timeline",
  "cycle2",
  "cycle3",
  "timeline-horizontal",
  "swot",
];

let errors = 0;

function fail(msg) {
  console.error(`ERROR: ${msg}`);
  errors += 1;
}

const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf8"));
const withAssets = catalog.templates.filter((t) => t.hasAssets);
const samples = JSON.parse(fs.readFileSync(SAMPLES_PATH, "utf8"));

if (catalog.templates.length !== registry.length) {
  fail(
    `Catalog count ${catalog.templates.length} !== registry count ${registry.length}`
  );
}

if (catalog.pilotOnly) {
  fail("Catalog is still in pilotOnly mode; run import without --pilot for full coverage");
}

if (withAssets.length !== registry.length) {
  fail(
    `Expected all ${registry.length} templates to have assets, found ${withAssets.length}`
  );
}

for (const type of EXPECTED_TYPES) {
  const count = withAssets.filter((t) => t.type === type).length;
  if (count === 0) fail(`Missing templates for type: ${type}`);
}

const required = "timeline1-color-v4--family--3";
if (!withAssets.some((t) => t.id === required)) {
  fail(`Missing required template: ${required}`);
}

for (const entry of withAssets) {
  const svg = path.join(ASSETS_DIR, `${entry.id}.svg`);
  const meta = path.join(ASSETS_DIR, `${entry.id}.json`);
  if (!fs.existsSync(svg)) fail(`Missing SVG asset: ${entry.id}`);
  if (!fs.existsSync(meta)) fail(`Missing JSON asset: ${entry.id}`);

  if (!samples[entry.id]) {
    fail(`Missing sample slots for ${entry.id}`);
  }

  if (entry.placeholderKeys.length > 0) {
    const companion = JSON.parse(fs.readFileSync(meta, "utf8"));
    for (const key of entry.placeholderKeys) {
      if (!companion.placeholders?.[key]) {
        fail(`${entry.id}: placeholder key ${key} missing in companion JSON`);
      }
    }
  }
}

if (errors > 0) {
  console.error(`\nValidation failed with ${errors} error(s).`);
  process.exit(1);
}

const byType = withAssets.reduce((m, t) => {
  m[t.type] = (m[t.type] || 0) + 1;
  return m;
}, {});

console.log(
  `Validated SVG diagram catalog: ${catalog.templates.length} entries, ${withAssets.length} with assets.`
);
console.log(`  By type: ${JSON.stringify(byType)}`);
