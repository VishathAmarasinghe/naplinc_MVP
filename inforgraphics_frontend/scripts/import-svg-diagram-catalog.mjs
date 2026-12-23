#!/usr/bin/env node
/**
 * Import SVG diagram registry into inforgraphics_frontend public assets.
 * Default: full catalog + all SVG/JSON assets (~2,876 templates).
 * Use --pilot for Phase A subset only (sequence + timeline-horizontal, count 3–5).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = path.resolve(SCRIPT_DIR, "..");
const REPO_ROOT = path.resolve(FRONTEND_ROOT, "..");

const SOURCE_REGISTRY = path.join(REPO_ROOT, "diagram_svgs/svg_registry.json");
const SOURCE_ASSETS = path.join(REPO_ROOT, "diagram_svgs/svgs_download");
const OUT_DIR = path.join(FRONTEND_ROOT, "public/templates/svg-diagrams");
const OUT_CATALOG = path.join(OUT_DIR, "catalog.json");
const OUT_SAMPLES = path.join(
  FRONTEND_ROOT,
  "lib/templates/svgDiagrams/generatedSampleSlots.json"
);
const OUT_ASSETS = path.join(OUT_DIR, "assets");

const PILOT_MODE = process.argv.includes("--pilot");
const PILOT_TYPES = new Set(["sequence", "timeline-horizontal"]);
const PILOT_COUNT_MIN = 3;
const PILOT_COUNT_MAX = 5;
const SEQUENCE_MAX_PER_BASE = 2;
const SEQUENCE_PILOT_CAP = 45;
const REQUIRED_PILOT_ID = "timeline1-color-v4--family--3";

function deriveBindingProfile(entry, meta) {
  const diagramType = meta?.diagram_type ?? entry.type;
  const version = entry.template_version ?? "v1";
  return `${diagramType}-${version}`;
}

function deriveSemanticTypes(type, category) {
  const types = [];
  if (type === "sequence") types.push("process_sequence");
  if (type === "timeline-horizontal" || type === "timeline") {
    types.push("process_timeline");
  }
  if (type === "timeline-vertical") types.push("process_timeline_vertical");
  if (type === "funnel") types.push("funnel_stages");
  if (type === "chronology") types.push("chronology");
  if (type.startsWith("cycle")) types.push("hub_cycle");
  if (type === "swot") types.push("swot_matrix");
  if (category?.includes("timeline")) types.push("process_timeline");
  return [...new Set(types)];
}

function deriveSelectionHints(entry) {
  const weight =
    entry.count >= 6 ? "high" : entry.count >= 4 ? "medium" : "low";
  return {
    bestFor: [entry.type, entry.category].filter(Boolean),
    avoidWhen: entry.require_central_subject ? ["simple linear process"] : [],
    visualWeight: weight,
    formality: entry.type === "swot" ? "corporate" : "professional",
  };
}

function isPilotCandidate(entry) {
  if (entry.count < PILOT_COUNT_MIN || entry.count > PILOT_COUNT_MAX) {
    return false;
  }
  return PILOT_TYPES.has(entry.type);
}

function loadCompanion(templateId) {
  const jsonPath = path.join(SOURCE_ASSETS, `${templateId}.json`);
  if (!fs.existsSync(jsonPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  } catch {
    return null;
  }
}

function normalizeEntry(entry, meta, hasAssets) {
  const placeholderKeys = meta?.placeholders
    ? Object.keys(meta.placeholders)
    : [];
  const diagramType = meta?.diagram_type ?? entry.type;
  const assetBase = `/templates/svg-diagrams/assets/${entry.template_id}`;

  return {
    id: entry.template_id,
    registryId: entry.id,
    displayName: entry.display_name || entry.template_id,
    type: entry.type,
    diagramType,
    category: entry.category,
    templateBase: entry.template_base,
    templateVersion: entry.template_version,
    count: entry.count,
    minCount: entry.min_count ?? entry.count,
    maxCount: entry.max_count ?? entry.count,
    orientation: entry.orientation || "unknown",
    hasIcons: Boolean(entry.has_icons ?? meta?.has_icons),
    hasText: Boolean(entry.has_text ?? meta?.has_text),
    requireCentralSubject: Boolean(entry.require_central_subject),
    width: entry.dimensions?.width ?? meta?.dimensions?.width ?? 648,
    height: entry.dimensions?.height ?? meta?.dimensions?.height ?? 540,
    rank: entry.rank ?? 999,
    placeholderKeys,
    bindingProfile: deriveBindingProfile(entry, meta),
    hasAssets,
    assetPaths: {
      svg: `${assetBase}.svg`,
      meta: `${assetBase}.json`,
    },
    selectionHints: deriveSelectionHints(entry),
    contentSignals: {
      semanticTypes: deriveSemanticTypes(entry.type, entry.category),
      minItemCount: entry.min_count ?? entry.count,
      maxItemCount: entry.max_count ?? entry.count,
      keywords: [entry.type, entry.category, entry.template_base].filter(Boolean),
    },
  };
}

function buildSampleSlots(placeholderKeys) {
  const placeholders = {};
  const icons = {};
  const samples = {
    title: "How AI Streamlines Creative Execution",
    subtitle: "The 3-step automation engine running your design system.",
  };

  for (const key of placeholderKeys) {
    if (key.startsWith("icon_")) {
      const n = parseInt(key.replace(/\D/g, ""), 10) || 1;
      icons[key] = ["🔄", "✨", "🧠", "📈", "🎯"][(n - 1) % 5];
    } else if (key.includes("title")) {
      placeholders[key] = samples.title;
    } else if (key.includes("step_text") || key.includes("text_")) {
      const n = parseInt(key.replace(/\D/g, ""), 10) || 1;
      const bodies = [
        "Automate iterations and positioning.",
        "Generate diverse style concepts instantly.",
        "Smart suggestions and design linting.",
        "Measure outcomes with clear KPIs.",
        "Scale what works across channels.",
      ];
      placeholders[key] = `Step ${n}\n${bodies[(n - 1) % bodies.length]}`;
    } else {
      placeholders[key] = `Sample ${key}`;
    }
  }

  const payload = { ...samples, placeholders };
  if (Object.keys(icons).length) payload.icons = icons;
  return payload;
}

function selectPilotCopySet(registry) {
  const pilotEntries = registry.filter(isPilotCandidate);
  const selected = new Set();

  for (const entry of pilotEntries) {
    if (entry.type === "timeline-horizontal") {
      selected.add(entry.template_id);
    }
  }

  selected.add(REQUIRED_PILOT_ID);

  const sequenceByBase = new Map();
  for (const entry of pilotEntries) {
    if (entry.type !== "sequence") continue;
    const key = `${entry.template_base}::${entry.count}`;
    const list = sequenceByBase.get(key) ?? [];
    list.push(entry);
    sequenceByBase.set(key, list);
  }

  let sequenceCount = 0;
  for (const list of sequenceByBase.values()) {
    list.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
    for (const entry of list.slice(0, SEQUENCE_MAX_PER_BASE)) {
      if (sequenceCount >= SEQUENCE_PILOT_CAP) break;
      selected.add(entry.template_id);
      sequenceCount += 1;
    }
  }

  return selected;
}

function shouldCopyEntry(entry, copyIds) {
  if (PILOT_MODE) return copyIds.has(entry.template_id);
  return true;
}

function copyIfNeeded(src, dest) {
  if (fs.existsSync(dest)) {
    const srcStat = fs.statSync(src);
    const destStat = fs.statSync(dest);
    if (srcStat.size === destStat.size && destStat.mtimeMs >= srcStat.mtimeMs) {
      return false;
    }
  }
  fs.copyFileSync(src, dest);
  return true;
}

function main() {
  if (!fs.existsSync(SOURCE_REGISTRY)) {
    console.error(`Missing registry: ${SOURCE_REGISTRY}`);
    process.exit(1);
  }

  const registry = JSON.parse(fs.readFileSync(SOURCE_REGISTRY, "utf8"));
  const copyIds = PILOT_MODE ? selectPilotCopySet(registry) : null;

  fs.mkdirSync(OUT_ASSETS, { recursive: true });

  const templates = [];
  const sampleSlots = {};
  let copied = 0;
  let skipped = 0;
  let missing = 0;

  for (const entry of registry) {
    const meta = loadCompanion(entry.template_id);
    const svgSrc = path.join(SOURCE_ASSETS, `${entry.template_id}.svg`);
    const jsonSrc = path.join(SOURCE_ASSETS, `${entry.template_id}.json`);
    const shouldCopy = shouldCopyEntry(entry, copyIds);
    const sourcesExist =
      fs.existsSync(svgSrc) && fs.existsSync(jsonSrc);
    const hasAssets = shouldCopy && sourcesExist;

    if (shouldCopy && !sourcesExist) {
      missing += 1;
    }

    if (hasAssets) {
      const svgDest = path.join(OUT_ASSETS, `${entry.template_id}.svg`);
      const jsonDest = path.join(OUT_ASSETS, `${entry.template_id}.json`);
      const didCopySvg = copyIfNeeded(svgSrc, svgDest);
      const didCopyJson = copyIfNeeded(jsonSrc, jsonDest);
      if (didCopySvg || didCopyJson) copied += 1;
      else skipped += 1;

      sampleSlots[entry.template_id] = buildSampleSlots(
        meta?.placeholders ? Object.keys(meta.placeholders) : []
      );
    }

    templates.push(normalizeEntry(entry, meta, hasAssets));
  }

  const catalog = {
    schemaVersion: 1,
    section: "svg-diagram",
    generatedAt: new Date().toISOString(),
    pilotOnly: PILOT_MODE,
    templates,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_CATALOG, `${JSON.stringify(catalog, null, 2)}\n`);
  fs.mkdirSync(path.dirname(OUT_SAMPLES), { recursive: true });
  fs.writeFileSync(OUT_SAMPLES, `${JSON.stringify(sampleSlots, null, 2)}\n`);

  const withAssets = templates.filter((t) => t.hasAssets).length;
  const byType = templates
    .filter((t) => t.hasAssets)
    .reduce((m, t) => {
      m[t.type] = (m[t.type] || 0) + 1;
      return m;
    }, {});

  console.log(
    `Imported SVG diagram catalog (${PILOT_MODE ? "pilot" : "full"}): ${templates.length} entries, ${withAssets} with assets.`
  );
  console.log(`  Copied/updated: ${copied}, skipped (unchanged): ${skipped}, missing source: ${missing}`);
  console.log(`  By type: ${JSON.stringify(byType)}`);
}

main();
