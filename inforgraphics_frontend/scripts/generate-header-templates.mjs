import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, "..");
const OUTPUT = path.join(ROOT, "public", "templates", "headers");
const CATALOG_PATH = path.join(OUTPUT, "catalog.json");
const SAMPLE_SLOTS_PATH = path.join(
  ROOT,
  "lib",
  "templates",
  "headers",
  "generatedSampleSlots.json",
);

const PRESETS = ["linkedin_1_1", "linkedin_4_5"];
const DEFAULT_HEIGHT = { linkedin_1_1: 140, linkedin_4_5: 170 };

const text = (tag, className, slotName, extraAttributes = "") =>
  `<${tag} class="${className}" data-slot="${slotName}" data-type="text"${extraAttributes}>{{${slotName}}}</${tag}>`;

const container = (className, content) =>
  `<div class="${className}" data-type="container">${content}</div>`;

const getRootClass = (id) => {
  const parts = id.split("-");
  if (parts.length >= 3) {
    return `${parts[0]}-${parts[1]}-${parts[2]}`;
  }
  return id;
};

const createTemplateCss = (template) => {
  const rootClass = getRootClass(template.id);
  const alignItems =
    template.layout.alignment === "center"
      ? "center"
      : template.layout.alignment === "end"
        ? "flex-end"
        : "flex-start";
  const textAlign = template.layout.alignment === "center" ? "center" : "left";

  const extras = template.extraCss ? `\n${template.extraCss.trim()}\n` : "\n";

  return `/* Generated header template styles for ${template.id} */
.hdr.${rootClass} {
  padding: clamp(20px, 4vw, 36px);
  max-width: min(960px, 100%);
  margin: 0 auto;
}

.hdr.${rootClass} [data-type="container"] {
  width: 100%;
}

.hdr.${rootClass} .hdr-stack,
.hdr.${rootClass} .hdr-floating-icon-wrap,
.hdr.${rootClass} .hdr-magazine {
  align-items: ${alignItems};
  text-align: ${textAlign};
}
${extras}`;
};

const createManifest = (template) => ({
  id: template.id,
  version: 1,
  group: template.group,
  name: template.name,
  description: template.description,
  status: "active",
  slots: {
    required: template.requiredSlots,
    optional: template.optionalSlots,
  },
  layout: {
    structure: template.layout.structure,
    iconPosition: template.layout.iconPosition,
    alignment: template.layout.alignment,
  },
  supportsPresets: PRESETS,
  estimatedHeightPx: template.estimatedHeightPx || DEFAULT_HEIGHT,
  tags: template.tags,
  files: {
    html: "template.html",
    css: "template.css",
  },
});

const createCatalogEntry = (template) => ({
  id: template.id,
  group: template.group,
  name: template.name,
  description: template.description,
  tags: template.tags,
  requiredSlots: template.requiredSlots,
  optionalSlots: template.optionalSlots,
  iconPosition: template.layout.iconPosition,
  status: "active",
});

const TEMPLATE_DEFS = [
  {
    id: "hdr-a-01-title-only",
    group: "A",
    name: "Title Only",
    description: "Single centered headline for direct topic introduction.",
    tags: ["minimal", "title", "centered"],
    requiredSlots: ["title"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-a-01" data-template-id="hdr-a-01-title-only" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        text("h1", "hdr-title", "title"),
      )}</header>`,
  },
  {
    id: "hdr-a-02-title-subtitle",
    group: "A",
    name: "Title + Subtitle",
    description: "Centered headline with supporting subtitle.",
    tags: ["subtitle", "intro", "balanced"],
    requiredSlots: ["title", "subtitle"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-a-02" data-template-id="hdr-a-02-title-subtitle" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("h1", "hdr-title", "title"),
          text("p", "hdr-subtitle", "subtitle"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-a-03-icon-title",
    group: "A",
    name: "Icon + Title",
    description: "Inline icon at the start followed by title.",
    tags: ["icon", "inline", "title"],
    requiredSlots: ["icon", "title"],
    optionalSlots: [],
    layout: { structure: "inline-row", iconPosition: "start", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-a-03" data-template-id="hdr-a-03-icon-title" data-section="header">${container(
        "hdr-inline-row",
        [
          text("span", "hdr-icon-slot", "icon"),
          text("h1", "hdr-title", "title"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-a-03-icon-title-icon-end",
    group: "A",
    name: "Title + End Icon",
    description: "Title followed by a trailing icon.",
    tags: ["icon", "inline", "end-icon"],
    requiredSlots: ["title", "icon"],
    optionalSlots: [],
    layout: { structure: "inline-row", iconPosition: "end", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-a-03" data-template-id="hdr-a-03-icon-title-icon-end" data-section="header">${container(
        "hdr-inline-row",
        [
          text("h1", "hdr-title", "title"),
          text("span", "hdr-icon-slot", "icon"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-a-03-icon-title-icon-top",
    group: "A",
    name: "Top Icon + Title",
    description: "Stacked icon above headline title.",
    tags: ["icon", "stack", "top-icon"],
    requiredSlots: ["icon", "title"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "top", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-a-03" data-template-id="hdr-a-03-icon-title-icon-top" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("span", "hdr-icon-slot", "icon"),
          text("h1", "hdr-title", "title"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-a-04-icon-title-subtitle",
    group: "A",
    name: "Icon + Title + Subtitle",
    description: "Leading icon with stacked title and subtitle.",
    tags: ["icon", "subtitle", "stack"],
    requiredSlots: ["icon", "title", "subtitle"],
    optionalSlots: [],
    layout: { structure: "split", iconPosition: "start", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-a-04" data-template-id="hdr-a-04-icon-title-subtitle" data-section="header">${container(
        "hdr-inline-row",
        [
          text("span", "hdr-icon-slot", "icon"),
          container(
            "hdr-stack hdr-stack--start",
            [
              text("h1", "hdr-title", "title"),
              text("p", "hdr-subtitle", "subtitle"),
            ].join(""),
          ),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-a-04-icon-title-subtitle-icon-end",
    group: "A",
    name: "Title/Subtitle + End Icon",
    description: "Title stack with trailing icon on the right.",
    tags: ["icon", "subtitle", "split"],
    requiredSlots: ["title", "subtitle", "icon"],
    optionalSlots: [],
    layout: { structure: "split", iconPosition: "end", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-a-04" data-template-id="hdr-a-04-icon-title-subtitle-icon-end" data-section="header">${container(
        "hdr-split",
        [
          container(
            "hdr-split__primary hdr-stack hdr-stack--start",
            [
              text("h1", "hdr-title", "title"),
              text("p", "hdr-subtitle", "subtitle"),
            ].join(""),
          ),
          container(
            "hdr-split__secondary",
            text("span", "hdr-icon-slot", "icon"),
          ),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-a-05-category-title",
    group: "A",
    name: "Category + Title",
    description: "Category label above bold title.",
    tags: ["category", "label", "title"],
    requiredSlots: ["category", "title"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-a-05" data-template-id="hdr-a-05-category-title" data-section="header">${container(
        "hdr-stack hdr-stack--start",
        [
          text("p", "hdr-label", "category"),
          text("h1", "hdr-title", "title"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-a-06-category-title-subtitle",
    group: "A",
    name: "Category + Title + Subtitle",
    description: "Category-led stacked heading with subtitle.",
    tags: ["category", "subtitle", "intro"],
    requiredSlots: ["category", "title", "subtitle"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-a-06" data-template-id="hdr-a-06-category-title-subtitle" data-section="header">${container(
        "hdr-stack hdr-stack--start",
        [
          text("p", "hdr-label", "category"),
          text("h1", "hdr-title", "title"),
          text("p", "hdr-subtitle", "subtitle"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-a-07-author-title",
    group: "A",
    name: "Author + Title",
    description: "Author attribution above the main title.",
    tags: ["author", "byline", "title"],
    requiredSlots: ["author", "title"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-a-07" data-template-id="hdr-a-07-author-title" data-section="header">${container(
        "hdr-stack hdr-stack--start",
        [
          text("p", "hdr-caption", "author"),
          text("h1", "hdr-title", "title"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-a-08-logo-title",
    group: "A",
    name: "Logo Box + Title",
    description: "Logo block paired with title in a split layout.",
    tags: ["logo", "brand", "split"],
    requiredSlots: ["logo", "title"],
    optionalSlots: [],
    layout: { structure: "split", iconPosition: "start", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-a-08" data-template-id="hdr-a-08-logo-title" data-section="header">${container(
        "hdr-inline-row",
        [
          text("span", "hdr-logo-slot", "logo"),
          text("h1", "hdr-title", "title"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-b-09-single-highlight-word",
    group: "B",
    name: "Single Highlight Word",
    description: "Lead and trail text around a highlighted core word.",
    tags: ["highlight", "emphasis", "centered"],
    requiredSlots: ["lead", "highlight", "trail"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-b-09" data-template-id="hdr-b-09-single-highlight-word" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("p", "hdr-lead", "lead"),
          text("h1", "hdr-highlight", "highlight"),
          text("p", "hdr-trail", "trail"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-b-10-highlight-phrase",
    group: "B",
    name: "Highlight Phrase",
    description: "Highlight phrase contained in a boxed accent treatment.",
    tags: ["highlight", "phrase", "boxed"],
    requiredSlots: ["lead", "highlight", "trail"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-b-10" data-template-id="hdr-b-10-highlight-phrase" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("p", "hdr-lead", "lead"),
          container(
            "hdr-highlight-box",
            text("h1", "hdr-highlight", "highlight"),
          ),
          text("p", "hdr-trail", "trail"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-b-11-marker-highlight",
    group: "B",
    name: "Marker Highlight",
    description: "Highlight text with marker-like background stroke.",
    tags: ["highlight", "marker", "accent"],
    requiredSlots: ["lead", "highlight", "trail"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    extraCss: `
.hdr.hdr-b-11 .hdr-highlight {
  color: var(--ink);
  background: linear-gradient(
    to top,
    color-mix(in srgb, var(--accent) 30%, transparent) 55%,
    transparent 55%
  );
  border-radius: 0;
  padding: 0 4px;
}
`,
    html: () =>
      `<header class="hdr hdr-b-11" data-template-id="hdr-b-11-marker-highlight" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("p", "hdr-lead", "lead"),
          text("h1", "hdr-highlight", "highlight"),
          text("p", "hdr-trail", "trail"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-b-12-highlight-box",
    group: "B",
    name: "Title Highlight Box",
    description: "Lead, boxed highlight, and trail in a tight stack.",
    tags: ["highlight", "box", "title"],
    requiredSlots: ["lead", "highlight", "trail"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-b-12" data-template-id="hdr-b-12-highlight-box" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("p", "hdr-lead", "lead"),
          container(
            "hdr-highlight-box",
            text("h1", "hdr-highlight", "highlight"),
          ),
          text("p", "hdr-trail", "trail"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-b-13-underlined-highlight",
    group: "B",
    name: "Underlined Highlight",
    description: "Highlight word with underlined emphasis style.",
    tags: ["highlight", "underline", "focus"],
    requiredSlots: ["lead", "highlight", "trail"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-b-13" data-template-id="hdr-b-13-underlined-highlight" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("p", "hdr-lead", "lead"),
          text(
            "h1",
            "hdr-highlight hdr-highlight--underline",
            "highlight",
            "Authority",
          ),
          text("p", "hdr-trail", "trail"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-b-14-outline-highlight",
    group: "B",
    name: "Outline Highlight",
    description: "Highlight word with outlined accent treatment.",
    tags: ["highlight", "outline", "emphasis"],
    requiredSlots: ["lead", "highlight", "trail"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-b-14" data-template-id="hdr-b-14-outline-highlight" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("p", "hdr-lead", "lead"),
          text(
            "h1",
            "hdr-highlight hdr-highlight--outline",
            "highlight",
            "Noise",
          ),
          text("p", "hdr-trail", "trail"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-b-15-gradient-highlight",
    group: "B",
    name: "Gradient Highlight",
    description: "Gradient accent effect applied to highlight slot.",
    tags: ["highlight", "gradient", "premium"],
    requiredSlots: ["lead", "highlight", "trail"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-b-15" data-template-id="hdr-b-15-gradient-highlight" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("p", "hdr-lead", "lead"),
          text(
            "h1",
            "hdr-highlight hdr-highlight--gradient",
            "highlight",
            "Unforgettable",
          ),
          text("p", "hdr-trail", "trail"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-c-16-large-number",
    group: "C",
    name: "Large Number",
    description: "Prominent number followed by title and optional subtitle.",
    tags: ["number", "data", "impact"],
    requiredSlots: ["number", "title"],
    optionalSlots: ["subtitle"],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-c-16" data-template-id="hdr-c-16-large-number" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("p", "hdr-display", "number"),
          text("h1", "hdr-title", "title"),
          text("p", "hdr-subtitle", "subtitle"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-c-17-badge-number",
    group: "C",
    name: "Badge Number",
    description: "Badge-style number paired with title.",
    tags: ["badge", "number", "label"],
    requiredSlots: ["number", "title"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-c-17" data-template-id="hdr-c-17-badge-number" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("p", "hdr-badge-pill", "number"),
          text("h1", "hdr-title", "title"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-c-18-number-subtitle",
    group: "C",
    name: "Number + Subtitle Stack",
    description: "Large number above title and subtitle.",
    tags: ["number", "stack", "subtitle"],
    requiredSlots: ["number", "title", "subtitle"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-c-18" data-template-id="hdr-c-18-number-subtitle" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("p", "hdr-display", "number"),
          text("h1", "hdr-title", "title"),
          text("p", "hdr-subtitle", "subtitle"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-c-19-ranking",
    group: "C",
    name: "Ranking Label",
    description: "Top ranking label style with supporting title.",
    tags: ["ranking", "label", "listicle"],
    requiredSlots: ["number", "title"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-c-19" data-template-id="hdr-c-19-ranking" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("p", "hdr-ranking-label", "number"),
          text("h1", "hdr-title", "title"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-c-20-year-based",
    group: "C",
    name: "Year-Based Header",
    description: "Year display followed by title.",
    tags: ["year", "trend", "timeframe"],
    requiredSlots: ["year", "title"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-c-20" data-template-id="hdr-c-20-year-based" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("p", "hdr-display", "year"),
          text("h1", "hdr-title", "title"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-d-21-large-percentage",
    group: "D",
    name: "Large Percentage",
    description: "Metric percentage with a contextual label.",
    tags: ["metric", "percentage", "kpi"],
    requiredSlots: ["metric", "label"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-d-21" data-template-id="hdr-d-21-large-percentage" data-section="header">${container(
        "hdr-metric-block hdr-stack hdr-stack--center",
        [
          text("p", "hdr-metric", "metric"),
          text("p", "hdr-subtitle", "label"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-d-22-revenue-number",
    group: "D",
    name: "Revenue Number",
    description: "Revenue-style numeric metric and descriptor label.",
    tags: ["revenue", "metric", "finance"],
    requiredSlots: ["metric", "label"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-d-22" data-template-id="hdr-d-22-revenue-number" data-section="header">${container(
        "hdr-metric-block hdr-stack hdr-stack--start",
        [
          text("p", "hdr-metric", "metric"),
          text("p", "hdr-subtitle", "label"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-d-23-followers-growth",
    group: "D",
    name: "Followers Growth",
    description: "From-to metric growth with directional arrow.",
    tags: ["growth", "before-after", "social"],
    requiredSlots: ["metricFrom", "metricTo", "label"],
    optionalSlots: ["arrow"],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-d-23" data-template-id="hdr-d-23-followers-growth" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          container(
            "hdr-metric-row",
            [
              text("p", "hdr-metric-growth", "metricFrom"),
              text("span", "hdr-metric-arrow", "arrow"),
              text("p", "hdr-metric-growth", "metricTo"),
            ].join(""),
          ),
          text("p", "hdr-subtitle", "label"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-d-24-time-saved",
    group: "D",
    name: "Time Saved",
    description: "Time metric with supporting operational label.",
    tags: ["time", "efficiency", "operations"],
    requiredSlots: ["metric", "label"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-d-24" data-template-id="hdr-d-24-time-saved" data-section="header">${container(
        "hdr-metric-block hdr-stack hdr-stack--center",
        [
          text("p", "hdr-metric", "metric"),
          text("p", "hdr-subtitle", "label"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-d-25-case-study",
    group: "D",
    name: "Case Study Metric",
    description: "Case label with metric and explanatory text.",
    tags: ["case-study", "metric", "proof"],
    requiredSlots: ["reportLabel", "metric", "label"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-d-25" data-template-id="hdr-d-25-case-study" data-section="header">${container(
        "hdr-stack hdr-stack--start",
        [
          text("p", "hdr-label", "reportLabel"),
          text("p", "hdr-metric", "metric"),
          text("p", "hdr-subtitle", "label"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-e-26-question-only",
    group: "E",
    name: "Question Only",
    description: "Single bold question headline.",
    tags: ["question", "hook", "minimal"],
    requiredSlots: ["title"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-e-26" data-template-id="hdr-e-26-question-only" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        text("h1", "hdr-question", "title"),
      )}</header>`,
  },
  {
    id: "hdr-e-27-question-subtitle",
    group: "E",
    name: "Question + Subtitle",
    description: "Question heading with a clarifying subtitle.",
    tags: ["question", "subtitle", "education"],
    requiredSlots: ["title", "subtitle"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-e-27" data-template-id="hdr-e-27-question-subtitle" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("h1", "hdr-question", "title"),
          text("p", "hdr-subtitle", "subtitle"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-e-28-curiosity-hook",
    group: "E",
    name: "Curiosity Hook",
    description: "Large hook-style title for attention capture.",
    tags: ["hook", "curiosity", "attention"],
    requiredSlots: ["title"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-e-28" data-template-id="hdr-e-28-curiosity-hook" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        text("h1", "hdr-hook", "title"),
      )}</header>`,
  },
  {
    id: "hdr-e-29-myth-buster",
    group: "E",
    name: "Myth Buster",
    description: "Myth-busting title style with reinforced framing.",
    tags: ["myth", "buster", "opinion"],
    requiredSlots: ["title"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "start" },
    extraCss: `
.hdr.hdr-e-29 .hdr-title {
  padding: 8px 14px;
  border-left: 4px solid var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
}
`,
    html: () =>
      `<header class="hdr hdr-e-29" data-template-id="hdr-e-29-myth-buster" data-section="header">${container(
        "hdr-stack hdr-stack--start",
        text("h1", "hdr-title", "title"),
      )}</header>`,
  },
  {
    id: "hdr-e-30-comparison-question",
    group: "E",
    name: "Comparison Question",
    description: "Side-by-side comparison framing with VS marker.",
    tags: ["comparison", "question", "debate"],
    requiredSlots: ["left", "vs", "right"],
    optionalSlots: [],
    layout: { structure: "comparison", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-e-30" data-template-id="hdr-e-30-comparison-question" data-section="header">${container(
        "hdr-comparison",
        [
          text("p", "hdr-comparison__side", "left"),
          text("p", "hdr-comparison__vs", "vs"),
          text("p", "hdr-comparison__side", "right"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-f-31-left-text-right-icon",
    group: "F",
    name: "Left Text Right Icon",
    description: "Title on left with icon on the right.",
    tags: ["split", "icon", "balanced"],
    requiredSlots: ["title", "icon"],
    optionalSlots: [],
    layout: { structure: "split", iconPosition: "end", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-f-31" data-template-id="hdr-f-31-left-text-right-icon" data-section="header">${container(
        "hdr-split",
        [
          container(
            "hdr-split__primary",
            text("h1", "hdr-title", "title"),
          ),
          container(
            "hdr-split__secondary",
            text("span", "hdr-icon-slot", "icon"),
          ),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-f-32-left-metric-right-text",
    group: "F",
    name: "Left Metric Right Text",
    description: "Metric on left with title/subtitle stack on right.",
    tags: ["split", "metric", "insight"],
    requiredSlots: ["metric", "title", "subtitle"],
    optionalSlots: [],
    layout: { structure: "split", iconPosition: "none", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-f-32" data-template-id="hdr-f-32-left-metric-right-text" data-section="header">${container(
        "hdr-split",
        [
          container(
            "hdr-split__secondary",
            text("p", "hdr-metric", "metric"),
          ),
          container(
            "hdr-split__primary hdr-stack hdr-stack--start",
            [
              text("h1", "hdr-title", "title"),
              text("p", "hdr-subtitle", "subtitle"),
            ].join(""),
          ),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-f-33-two-column",
    group: "F",
    name: "Two Column",
    description: "Two-column title and subtitle composition.",
    tags: ["columns", "layout", "editorial"],
    requiredSlots: ["title", "subtitle"],
    optionalSlots: [],
    layout: { structure: "two-column", iconPosition: "none", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-f-33" data-template-id="hdr-f-33-two-column" data-section="header">${container(
        "hdr-two-col",
        [
          container(
            "hdr-stack hdr-stack--start",
            text("h1", "hdr-title", "title"),
          ),
          container(
            "hdr-stack hdr-stack--start",
            text("p", "hdr-subtitle", "subtitle"),
          ),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-f-34-grid-layout",
    group: "F",
    name: "Grid Layout",
    description: "Grid header with title, metric, and icon.",
    tags: ["grid", "metric", "icon"],
    requiredSlots: ["title", "metric", "icon"],
    optionalSlots: [],
    layout: { structure: "grid", iconPosition: "end", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-f-34" data-template-id="hdr-f-34-grid-layout" data-section="header">${container(
        "hdr-grid-2x2",
        [
          text("h1", "hdr-title", "title"),
          text("span", "hdr-icon-slot", "icon"),
          text("p", "hdr-metric", "metric"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-f-35-zig-zag",
    group: "F",
    name: "Zig Zag",
    description: "Zig-zag layout with offset subtitle.",
    tags: ["zigzag", "split", "editorial"],
    requiredSlots: ["title", "subtitle"],
    optionalSlots: [],
    layout: { structure: "zig-zag", iconPosition: "none", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-f-35" data-template-id="hdr-f-35-zig-zag" data-section="header">${container(
        "hdr-zigzag",
        [
          text("h1", "hdr-title", "title"),
          text(
            "p",
            "hdr-subtitle hdr-zigzag__subtitle",
            "subtitle",
            "AI-Accelerated Execution",
          ),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-g-36-stack-words",
    group: "G",
    name: "Stack Words",
    description: "Three stacked emphasis keywords.",
    tags: ["keywords", "stack", "branding"],
    requiredSlots: ["keyword1", "keyword2", "keyword3"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-g-36" data-template-id="hdr-g-36-stack-words" data-section="header">${container(
        "hdr-keywords-stack",
        [
          text("p", "hdr-keyword", "keyword1"),
          text("p", "hdr-keyword", "keyword2"),
          text("p", "hdr-keyword", "keyword3"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-g-37-hero-word",
    group: "G",
    name: "Hero Word",
    description: "Hero headline word with supporting subtitle.",
    tags: ["hero", "display", "subtitle"],
    requiredSlots: ["title", "subtitle"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-g-37" data-template-id="hdr-g-37-hero-word" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          text("h1", "hdr-display", "title"),
          text("p", "hdr-subtitle", "subtitle"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-g-38-three-keywords",
    group: "G",
    name: "Three Keywords Row",
    description: "Horizontal row of three primary keywords.",
    tags: ["keywords", "row", "impact"],
    requiredSlots: ["keyword1", "keyword2", "keyword3"],
    optionalSlots: [],
    layout: { structure: "inline-row", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-g-38" data-template-id="hdr-g-38-three-keywords" data-section="header">${container(
        "hdr-keywords-row",
        [
          text("p", "hdr-keyword", "keyword1"),
          text("p", "hdr-keyword", "keyword2"),
          text("p", "hdr-keyword", "keyword3"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-g-39-framework-label",
    group: "G",
    name: "Framework Label",
    description: "Framework badge label with title.",
    tags: ["framework", "label", "method"],
    requiredSlots: ["label", "title"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-g-39" data-template-id="hdr-g-39-framework-label" data-section="header">${container(
        "hdr-stack hdr-stack--start",
        [
          text("p", "hdr-framework-label", "label"),
          text("h1", "hdr-title", "title"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-g-40-pill-label-title",
    group: "G",
    name: "Pill Label + Title",
    description: "Pill category label with title.",
    tags: ["pill", "category", "title"],
    requiredSlots: ["category", "title"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-g-40" data-template-id="hdr-g-40-pill-label-title" data-section="header">${container(
        "hdr-stack hdr-stack--start",
        [
          text("p", "hdr-pill-label", "category"),
          text("h1", "hdr-title", "title"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-h-41-floating-icon",
    group: "H",
    name: "Floating Icon",
    description: "Floating icon above title and subtitle.",
    tags: ["icon", "floating", "hero"],
    requiredSlots: ["icon", "title", "subtitle"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "top", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-h-41" data-template-id="hdr-h-41-floating-icon" data-section="header">${container(
        "hdr-floating-icon-wrap",
        [
          text("span", "hdr-floating-icon", "icon"),
          text("h1", "hdr-title", "title"),
          text("p", "hdr-subtitle", "subtitle"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-h-42-vertical-accent-line",
    group: "H",
    name: "Vertical Accent Line",
    description: "Accent rail with title and subtitle content.",
    tags: ["accent", "rail", "editorial"],
    requiredSlots: ["title", "subtitle"],
    optionalSlots: [],
    layout: { structure: "accent-rail", iconPosition: "none", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-h-42" data-template-id="hdr-h-42-vertical-accent-line" data-section="header">${container(
        "hdr-accent-rail",
        [
          container("hdr-accent-rail__line", ""),
          container(
            "hdr-stack hdr-stack--start",
            [
              text("h1", "hdr-title", "title"),
              text("p", "hdr-subtitle", "subtitle"),
            ].join(""),
          ),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-h-43-side-badge",
    group: "H",
    name: "Side Badge",
    description: "Side badge with title and subtitle stack.",
    tags: ["badge", "side", "label"],
    requiredSlots: ["badge", "title", "subtitle"],
    optionalSlots: [],
    layout: { structure: "split", iconPosition: "start", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-h-43" data-template-id="hdr-h-43-side-badge" data-section="header">${container(
        "hdr-side-badge-wrap",
        [
          text("p", "hdr-side-badge", "badge"),
          container(
            "hdr-stack hdr-stack--start",
            [
              text("h1", "hdr-title", "title"),
              text("p", "hdr-subtitle", "subtitle"),
            ].join(""),
          ),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-h-44-glass-card",
    group: "H",
    name: "Glass Card",
    description: "Glassmorphism card wrapping title and subtitle.",
    tags: ["glass", "card", "premium"],
    requiredSlots: ["title", "subtitle"],
    optionalSlots: [],
    layout: { structure: "card", iconPosition: "none", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-h-44" data-template-id="hdr-h-44-glass-card" data-section="header">${container(
        "hdr-glass-card",
        container(
          "hdr-stack hdr-stack--start",
          [
            text("h1", "hdr-title", "title"),
            text("p", "hdr-subtitle", "subtitle"),
          ].join(""),
        ),
      )}</header>`,
  },
  {
    id: "hdr-h-45-dark-hero",
    group: "H",
    name: "Dark Hero",
    description: "Dark hero block with title and highlighted keyword.",
    tags: ["dark", "hero", "highlight"],
    requiredSlots: ["title", "highlight"],
    optionalSlots: [],
    layout: { structure: "card", iconPosition: "none", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-h-45" data-template-id="hdr-h-45-dark-hero" data-section="header">${container(
        "hdr-dark-hero",
        container(
          "hdr-stack hdr-stack--start",
          [
            text("h1", "hdr-title", "title"),
            text("p", "hdr-highlight", "highlight"),
          ].join(""),
        ),
      )}</header>`,
  },
  {
    id: "hdr-h-46-spotlight-keyword",
    group: "H",
    name: "Spotlight Keyword",
    description: "Lead and trail text around a spotlight highlight keyword.",
    tags: ["spotlight", "highlight", "centered"],
    requiredSlots: ["lead", "highlight", "trail"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-h-46" data-template-id="hdr-h-46-spotlight-keyword" data-section="header">${container(
        "hdr-spotlight",
        [
          text("p", "hdr-lead", "lead"),
          text("h1", "hdr-highlight", "highlight"),
          text("p", "hdr-trail", "trail"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-h-47-circle-badge-metric",
    group: "H",
    name: "Circle Badge Metric",
    description: "Circle metric with label and optional title.",
    tags: ["circle", "metric", "badge"],
    requiredSlots: ["metric", "label"],
    optionalSlots: ["title"],
    layout: { structure: "split", iconPosition: "start", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-h-47" data-template-id="hdr-h-47-circle-badge-metric" data-section="header">${container(
        "hdr-inline-row",
        [
          text("p", "hdr-circle-metric", "metric"),
          container(
            "hdr-stack hdr-stack--start",
            [
              text("p", "hdr-subtitle", "label"),
              text("h1", "hdr-title", "title"),
            ].join(""),
          ),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-h-48-timeline",
    group: "H",
    name: "Timeline Header",
    description: "Timeline from-to values with contextual label.",
    tags: ["timeline", "progression", "before-after"],
    requiredSlots: ["timelineFrom", "timelineTo", "label"],
    optionalSlots: ["arrow"],
    layout: { structure: "stack", iconPosition: "none", alignment: "center" },
    html: () =>
      `<header class="hdr hdr-h-48" data-template-id="hdr-h-48-timeline" data-section="header">${container(
        "hdr-stack hdr-stack--center",
        [
          container(
            "hdr-timeline",
            [
              text("span", "hdr-title", "timelineFrom"),
              text("span", "hdr-timeline__arrow", "arrow"),
              text("span", "hdr-title", "timelineTo"),
            ].join(""),
          ),
          text("p", "hdr-subtitle", "label"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-h-49-report",
    group: "H",
    name: "Report Header",
    description: "Report label paired with title.",
    tags: ["report", "label", "formal"],
    requiredSlots: ["reportLabel", "title"],
    optionalSlots: [],
    layout: { structure: "stack", iconPosition: "none", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-h-49" data-template-id="hdr-h-49-report" data-section="header">${container(
        "hdr-stack hdr-stack--start",
        [
          text("p", "hdr-label", "reportLabel"),
          text("h1", "hdr-title", "title"),
        ].join(""),
      )}</header>`,
  },
  {
    id: "hdr-h-50-magazine-cover",
    group: "H",
    name: "Magazine Cover",
    description: "Magazine-inspired composition with category and byline.",
    tags: ["magazine", "editorial", "cover"],
    requiredSlots: ["category", "title", "subtitle", "author"],
    optionalSlots: [],
    layout: { structure: "magazine", iconPosition: "none", alignment: "start" },
    html: () =>
      `<header class="hdr hdr-h-50" data-template-id="hdr-h-50-magazine-cover" data-section="header">${container(
        "hdr-magazine",
        [
          text("p", "hdr-pill-label", "category"),
          text("h1", "hdr-display", "title"),
          text("p", "hdr-subtitle", "subtitle"),
          text("p", "hdr-caption", "author"),
        ].join(""),
      )}</header>`,
  },
];

const SLOT_FALLBACKS = {
  title: "Your Headline Here",
  subtitle: "Supporting subtitle text",
  category: "MARKETING",
  author: "By Jane Doe",
  icon: "🚀",
  logo: "N",
  highlight: "HIGHLIGHT",
  lead: "The future of",
  trail: "starts here",
  number: "5",
  badge: "NEW",
  metric: "327%",
  metricFrom: "0",
  metricTo: "10K",
  label: "Growth",
  keyword1: "CREATE",
  keyword2: "GROW",
  keyword3: "MONETIZE",
  left: "Good Content",
  right: "Great Content",
  vs: "vs",
  year: "2026",
  timelineFrom: "2024",
  timelineTo: "2026",
  reportLabel: "REPORT",
  arrow: "→",
  caseLabel: "CASE STUDY",
};

const RICH_SAMPLES = {
  "hdr-a-01-title-only": { title: "3 Levels of LinkedIn Growth" },
  "hdr-b-09-single-highlight-word": {
    lead: "Build a",
    highlight: "PERSONAL BRAND",
    trail: "That Wins",
  },
  "hdr-c-16-large-number": {
    number: "5",
    title: "LinkedIn Hacks",
    subtitle: "For Creators",
  },
  "hdr-d-21-large-percentage": { metric: "327%", label: "Reach Growth" },
  "hdr-e-26-question-only": { title: "Why Do Posts Fail?" },
  "hdr-g-36-stack-words": {
    keyword1: "CREATE",
    keyword2: "GROW",
    keyword3: "MONETIZE",
  },
  "hdr-h-50-magazine-cover": {
    category: "CATEGORY",
    title: "State of AI Marketing",
    subtitle: "Annual industry report",
    author: "By Naplinc Research",
  },
};

function buildSampleSlots(template) {
  const rich = RICH_SAMPLES[template.id] ?? {};
  const slots = {};
  for (const key of [...template.requiredSlots, ...template.optionalSlots]) {
    slots[key] = rich[key] ?? SLOT_FALLBACKS[key] ?? `Sample ${key}`;
  }
  return slots;
}

const sampleSlots = {};

for (const template of TEMPLATE_DEFS) {
  const templateDir = path.join(OUTPUT, template.id);
  fs.mkdirSync(templateDir, { recursive: true });

  const manifest = createManifest(template);
  const templateHtml = `${template.html()}\n`;
  const templateCss = `${createTemplateCss(template).trim()}\n`;

  fs.writeFileSync(
    path.join(templateDir, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );
  fs.writeFileSync(path.join(templateDir, "template.html"), templateHtml, "utf8");
  fs.writeFileSync(path.join(templateDir, "template.css"), templateCss, "utf8");

  sampleSlots[template.id] = buildSampleSlots(template);
}

const catalog = {
  schemaVersion: 1,
  section: "header",
  templates: TEMPLATE_DEFS.map(createCatalogEntry),
};

fs.mkdirSync(path.dirname(CATALOG_PATH), { recursive: true });
fs.writeFileSync(CATALOG_PATH, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");

fs.mkdirSync(path.dirname(SAMPLE_SLOTS_PATH), { recursive: true });
fs.writeFileSync(
  SAMPLE_SLOTS_PATH,
  `${JSON.stringify(sampleSlots, null, 2)}\n`,
  "utf8",
);

console.log(`Generated ${TEMPLATE_DEFS.length} header templates.`);
