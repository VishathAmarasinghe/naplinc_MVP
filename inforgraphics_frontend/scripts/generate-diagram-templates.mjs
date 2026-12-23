import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, "..");
const OUTPUT = path.join(ROOT, "public", "templates", "diagrams");
const CATALOG_PATH = path.join(OUTPUT, "catalog.json");
const SAMPLE_SLOTS_PATH = path.join(
  ROOT,
  "lib",
  "templates",
  "diagrams",
  "generatedSampleSlots.json"
);

const PRESETS = ["linkedin_1_1", "linkedin_4_5"];

const text = (tag, className, slotName, extra = "") =>
  `<${tag} class="${className}" data-slot="${slotName}" data-type="text"${extra}>{{${slotName}}}</${tag}>`;

const container = (className, content, extraAttrs = "") =>
  `<div class="${className}" data-type="container"${extraAttrs}>${content}</div>`;

const getRootClass = (id) => id.replace(/^diag-|^viz-/, "").replace(/-/g, "-");

const DIAGRAM_TEMPLATES = [
  {
    id: "diag-01-timeline-horizontal",
    group: "1",
    name: "Timeline Horizontal",
    description:
      "Horizontal timeline with dashed connector, icon nodes, and title/body blocks. Extensible via nodes[] array.",
    sourceRef: "diagram_library#timeline-horizontal",
    accent: "coral",
    diagramType: "timeline_horizontal",
    diagramCategory: "structural",
    renderMode: "css",
    tags: ["timeline", "workflow", "process", "repeatable"],
    requiredSlots: [],
    optionalSlots: ["title", "subtitle"],
    repeatable: {
      nodes: {
        min: 3,
        max: 8,
        itemSlots: {
          required: ["title", "body"],
          optional: ["icon", "tone"],
        },
      },
    },
    html: () =>
      `<article class="diag diag-v1 diag-01 diag--timeline-horizontal" data-template-id="diag-01-timeline-horizontal" data-section="diagram" data-accent="coral" data-diagram-type="timeline_horizontal">${container(
        "diag-header",
        [
          text("h3", "diag-title", "title"),
          text("p", "diag-subtitle", "subtitle"),
        ].join(""),
        ` data-optional-slots="title,subtitle"`
      )}${container(
        "diag-timeline-track",
        `{{#nodes}}${container(
          "diag-timeline-node",
          [
            text("div", "diag-timeline-icon", "icon", ` data-zone="icon"`),
            container(
              "diag-timeline-block",
              [
                text("div", "diag-timeline-block-title", "title"),
                text("p", "diag-timeline-block-desc", "body"),
              ].join("")
            ),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/nodes}}`
      )}</article>`,
  },
  {
    id: "diag-02-funnel-layers",
    group: "2",
    name: "Funnel Layers",
    description:
      "Tapered funnel layers with wedge labels and supporting body copy. Extensible via layers[] array.",
    sourceRef: "diagram_library#funnel-layers",
    accent: "sage",
    diagramType: "funnel_layers",
    diagramCategory: "structural",
    renderMode: "css",
    tags: ["funnel", "layers", "process", "repeatable"],
    requiredSlots: [],
    optionalSlots: ["title", "subtitle"],
    repeatable: {
      layers: {
        min: 2,
        max: 7,
        itemSlots: {
          required: ["number", "title", "body"],
          optional: ["subtitle", "tone"],
        },
      },
    },
    html: () =>
      `<article class="diag diag-v1 diag-02 diag--funnel-layers" data-template-id="diag-02-funnel-layers" data-section="diagram" data-accent="sage" data-diagram-type="funnel_layers">${container(
        "diag-header",
        [
          text("h3", "diag-title", "title"),
          text("p", "diag-subtitle", "subtitle"),
        ].join("")
      )}${`{{#layers}}${container(
        "diag-funnel-row",
        [
          text("div", "diag-funnel-body", "body"),
          container(
            "diag-funnel-wedge",
            [
              text("span", "diag-funnel-wedge-num", "number"),
              text("span", "diag-funnel-wedge-title", "title"),
              text("span", "diag-funnel-wedge-subtitle", "subtitle"),
            ].join(""),
            ` data-tone="{{tone}}"`
          ),
        ].join(""),
        ` data-item-index="{{@index0}}"`
      )}{{/layers}}`}</article>`,
  },
  {
    id: "diag-03-io-matrix",
    group: "3",
    name: "Input Output Matrix",
    description:
      "Side-by-side inputs and outputs with arrow channel. Extensible via inputs[] and outputs[] arrays.",
    sourceRef: "diagram_library#io-matrix",
    accent: "sage",
    diagramType: "io_matrix",
    diagramCategory: "structural",
    renderMode: "css",
    tags: ["inputs", "outputs", "matrix", "flow", "repeatable"],
    requiredSlots: ["inputsTitle", "outputsTitle"],
    optionalSlots: ["title"],
    repeatable: {
      inputs: {
        min: 2,
        max: 8,
        itemSlots: {
          required: ["number", "title", "body"],
          optional: ["icon"],
        },
      },
      outputs: {
        min: 2,
        max: 8,
        itemSlots: {
          required: ["title", "body"],
          optional: [],
        },
      },
    },
    html: () =>
      `<article class="diag diag-v1 diag-03 diag--io-matrix" data-template-id="diag-03-io-matrix" data-section="diagram" data-accent="sage" data-diagram-type="io_matrix">${text(
        "h3",
        "diag-title",
        "title"
      )}${container(
        "diag-io-grid",
        [
          container(
            "diag-io-col diag-io-col--inputs",
            [
              text("div", "diag-io-header diag-io-header--inputs", "inputsTitle"),
              container(
                "diag-io-stack",
                `{{#inputs}}${container(
                  "diag-io-row diag-io-row--input",
                  [
                    text("span", "diag-io-num", "number"),
                    container(
                      "diag-io-content",
                      [
                        text("strong", "diag-io-content-title", "title"),
                        text("span", "diag-io-content-body", "body"),
                      ].join("")
                    ),
                    text("div", "diag-io-icon", "icon", ` data-zone="icon"`),
                  ].join(""),
                  ` data-item-index="{{@index0}}"`
                )}{{/inputs}}`
              ),
            ].join("")
          ),
          container(
            "diag-io-arrows",
            `{{#inputs}}<div class="diag-io-arrow" aria-hidden="true">→</div>{{/inputs}}`
          ),
          container(
            "diag-io-col diag-io-col--outputs",
            [
              text("div", "diag-io-header diag-io-header--outputs", "outputsTitle"),
              container(
                "diag-io-stack",
                `{{#outputs}}${container(
                  "diag-io-row diag-io-row--output",
                  [
                    `<span class="diag-io-check" aria-hidden="true">✓</span>`,
                    container(
                      "diag-io-content",
                      [
                        text("strong", "diag-io-content-title", "title"),
                        text("span", "diag-io-content-body", "body"),
                      ].join("")
                    ),
                  ].join(""),
                  ` data-item-index="{{@index0}}"`
                )}{{/outputs}}`
              ),
            ].join("")
          ),
        ].join("")
      )}</article>`,
  },
  {
    id: "viz-01-bar-horizontal",
    group: "4",
    name: "Bar Chart Horizontal",
    description:
      "Data-driven horizontal bar chart. Provide label + value; bar width is computed automatically.",
    sourceRef: "diagram_library#bar-horizontal",
    accent: "sage",
    diagramType: "bar_horizontal",
    diagramCategory: "chart",
    renderMode: "css",
    computedFields: ["barWidth"],
    tags: ["chart", "bar", "metrics", "repeatable"],
    requiredSlots: [],
    optionalSlots: ["title", "subtitle"],
    repeatable: {
      items: {
        min: 2,
        max: 10,
        itemSlots: {
          required: ["label", "value"],
          optional: ["tone"],
        },
      },
    },
    html: () =>
      `<article class="diag diag-v1 viz-01 diag--bar-horizontal" data-template-id="viz-01-bar-horizontal" data-section="diagram" data-accent="sage" data-diagram-type="bar_horizontal">${container(
        "diag-header",
        [
          text("h3", "diag-title", "title"),
          text("p", "diag-subtitle", "subtitle"),
        ].join("")
      )}${container(
        "diag-bar-table",
        `{{#items}}${container(
          "diag-bar-row",
          [
            text("div", "diag-bar-label", "label"),
            container(
              "diag-bar-track",
              `<div class="diag-bar-fill" data-tone="{{tone}}" style="width: {{barWidth}}%"></div>`
            ),
            text("div", "diag-bar-value", "value"),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/items}}`
      )}</article>`,
  },
  {
    id: "viz-02-progress-row",
    group: "5",
    name: "Progress Row",
    description:
      "Compact progress bars with label and value. Bar width computed from numeric values.",
    sourceRef: "diagram_library#progress-row",
    accent: "coral",
    diagramType: "progress_row",
    diagramCategory: "chart",
    renderMode: "css",
    computedFields: ["barWidth"],
    tags: ["chart", "progress", "metrics", "repeatable"],
    requiredSlots: [],
    optionalSlots: ["title"],
    repeatable: {
      items: {
        min: 2,
        max: 8,
        itemSlots: {
          required: ["label", "value"],
          optional: ["tone"],
        },
      },
    },
    html: () =>
      `<article class="diag diag-v1 viz-02 diag--progress-row" data-template-id="viz-02-progress-row" data-section="diagram" data-accent="coral" data-diagram-type="progress_row">${text(
        "h3",
        "diag-title",
        "title"
      )}${container(
        "diag-progress-list",
        `{{#items}}${container(
          "diag-progress-item",
          [
            text("div", "diag-progress-label", "label"),
            text("div", "diag-progress-value", "value"),
            container(
              "diag-progress-track",
              `<div class="diag-progress-fill" data-tone="{{tone}}" style="width: {{barWidth}}%"></div>`
            ),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/items}}`
      )}</article>`,
  },
  {
    id: "viz-03-donut-chart",
    group: "6",
    name: "Donut Chart",
    description:
      "SVG donut chart with legend. Segment arcs computed from numeric values in items[].",
    sourceRef: "diagram_library#donut-chart",
    accent: "sage",
    diagramType: "donut",
    diagramCategory: "chart",
    renderMode: "svg_computed",
    computedFields: ["pathD", "pct", "segments"],
    tags: ["chart", "donut", "pie", "svg", "repeatable"],
    requiredSlots: [],
    optionalSlots: ["title", "centerLabel", "centerValue"],
    repeatable: {
      items: {
        min: 2,
        max: 6,
        itemSlots: {
          required: ["label", "value"],
          optional: ["tone"],
        },
      },
    },
    html: () =>
      `<article class="diag diag-v1 viz-03 diag--donut-chart" data-template-id="viz-03-donut-chart" data-section="diagram" data-accent="sage" data-diagram-type="donut">${text(
        "h3",
        "diag-title",
        "title"
      )}${container(
        "diag-donut-layout",
        [
          container(
            "diag-donut-chart",
            [
              `<svg viewBox="0 0 200 200" role="img" aria-hidden="true">{{#segments}}<path class="diag-donut-segment" data-tone="{{tone}}" d="{{pathD}}"></path>{{/segments}}</svg>`,
              container(
                "diag-donut-center",
                [
                  text("span", "diag-donut-center-value", "centerValue"),
                  text("span", "diag-donut-center-label", "centerLabel"),
                ].join("")
              ),
            ].join("")
          ),
          container(
            "diag-donut-legend",
            `{{#items}}${container(
              "diag-donut-legend-item",
              [
                `<span class="diag-donut-swatch" data-tone="{{tone}}" aria-hidden="true"></span>`,
                text("span", "", "label"),
                text("span", "diag-donut-legend-pct", "pct"),
              ].join(""),
              ` data-item-index="{{@index0}}"`
            )}{{/items}}`
          ),
        ].join("")
      )}</article>`,
  },
];

const SAMPLE_CONTENT = {
  "diag-01-timeline-horizontal": {
    title: "Content Workflow Pipeline",
    subtitle: "Four stages from idea to published post",
    nodes: [
      {
        icon: "💡",
        title: "Ideate",
        body: "Capture topics from trends, notes, and audience questions.",
      },
      {
        icon: "✎",
        title: "Draft",
        body: "Turn the outline into a first draft with your voice rules applied.",
      },
      {
        icon: "🎨",
        title: "Design",
        body: "Add infographic sections, charts, and visual hierarchy.",
      },
      {
        icon: "🚀",
        title: "Publish",
        body: "Schedule on LinkedIn and repurpose into carousel slides.",
      },
    ],
  },
  "diag-02-funnel-layers": {
    title: "Growth Funnel Stages",
    subtitle: "From awareness to revenue",
    layers: [
      {
        number: "1",
        title: "Awareness",
        subtitle: "Top of funnel",
        body: "Reach new audiences through posts, comments, and collaborations.",
        tone: "1",
      },
      {
        number: "2",
        title: "Engagement",
        subtitle: "Interest",
        body: "Drive saves, replies, and profile visits with value-first content.",
        tone: "2",
      },
      {
        number: "3",
        title: "Conversion",
        subtitle: "Decision",
        body: "Convert engaged followers with offers, demos, and lead magnets.",
        tone: "3",
      },
      {
        number: "4",
        title: "Retention",
        subtitle: "Loyalty",
        body: "Keep customers with onboarding, updates, and community touchpoints.",
        tone: "4",
      },
    ],
  },
  "diag-03-io-matrix": {
    title: "Voice Project Setup",
    inputsTitle: "What You Feed It",
    outputsTitle: "What You Get Back",
    inputs: [
      {
        number: "1",
        title: "Upload your writing samples",
        body: "Newsletters, posts, decks — anything that sounds like you.",
        icon: "📤",
      },
      {
        number: "2",
        title: "Add a tone document",
        body: "Voice rules, banned phrases, and audience definition in one file.",
        icon: "✎",
      },
      {
        number: "3",
        title: "Define output templates",
        body: "Post formats, hooks, and CTA patterns you reuse weekly.",
        icon: "📋",
      },
    ],
    outputs: [
      {
        title: "On-brand first drafts",
        body: "Every output matches your phrasing and opinion style.",
      },
      {
        title: "Faster iteration cycles",
        body: "Skip the blank page — edit instead of writing from scratch.",
      },
      {
        title: "Consistent publishing cadence",
        body: "Reuse templates so weekly content stays predictable.",
      },
    ],
  },
  "viz-01-bar-horizontal": {
    title: "Traffic by Channel",
    subtitle: "Share of total sessions (Q1)",
    items: [
      { label: "Organic search", value: "68%" },
      { label: "LinkedIn", value: "42%" },
      { label: "Email", value: "28%" },
      { label: "Paid ads", value: "15%" },
    ],
  },
  "viz-02-progress-row": {
    title: "Quarterly Goal Progress",
    items: [
      { label: "Newsletter subscribers", value: "82%" },
      { label: "Inbound demo requests", value: "64%" },
      { label: "Content publish rate", value: "91%" },
      { label: "Pipeline influenced", value: "47%" },
    ],
  },
  "viz-03-donut-chart": {
    title: "Budget Allocation",
    centerLabel: "Total",
    centerValue: "$100K",
    items: [
      { label: "Content & creative", value: "35" },
      { label: "Paid acquisition", value: "25" },
      { label: "Tools & ops", value: "20" },
      { label: "Events", value: "12" },
      { label: "Other", value: "8" },
    ],
  },
};

const createManifest = (template) => ({
  id: template.id,
  version: 1,
  group: template.group,
  name: template.name,
  description: template.description,
  status: "active",
  sourceRef: template.sourceRef,
  slots: {
    required: template.requiredSlots,
    optional: template.optionalSlots,
  },
  ...(template.repeatable ? { repeatable: template.repeatable } : {}),
  ...(template.computedFields ? { computedFields: template.computedFields } : {}),
  layout: {
    accent: template.accent,
    diagramType: template.diagramType,
    diagramCategory: template.diagramCategory,
    renderMode: template.renderMode,
  },
  supportsPresets: PRESETS,
  tags: template.tags,
  files: {
    html: "template.html",
    css: "template.css",
  },
});

const createTemplateCss = (template) =>
  `/* Diagram template: ${template.id} */
.diag.${template.id.split("-").slice(0, 2).join("-")} {
  max-width: min(100%, 900px);
}
`;

function writeTemplate(template) {
  const dir = path.join(OUTPUT, template.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "manifest.json"),
    JSON.stringify(createManifest(template), null, 2) + "\n"
  );
  fs.writeFileSync(
    path.join(dir, "template.html"),
    template.html().replace(/>\s+</g, "><").trim() + "\n"
  );
  fs.writeFileSync(path.join(dir, "template.css"), createTemplateCss(template));
}

const catalog = {
  schemaVersion: 1,
  section: "diagram",
  source: "diagram_library_v1",
  templates: DIAGRAM_TEMPLATES.map((t) => ({
    id: t.id,
    group: t.group,
    name: t.name,
    description: t.description,
    tags: t.tags,
    requiredSlots: t.requiredSlots,
    optionalSlots: t.optionalSlots,
    ...(t.repeatable ? { repeatable: t.repeatable } : {}),
    accent: t.accent,
    diagramType: t.diagramType,
    diagramCategory: t.diagramCategory,
    renderMode: t.renderMode,
    status: "active",
  })),
};

fs.mkdirSync(OUTPUT, { recursive: true });
fs.mkdirSync(path.dirname(SAMPLE_SLOTS_PATH), { recursive: true });

for (const template of DIAGRAM_TEMPLATES) {
  writeTemplate(template);
}

fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2) + "\n");
fs.writeFileSync(SAMPLE_SLOTS_PATH, JSON.stringify(SAMPLE_CONTENT, null, 2) + "\n");

console.log(`Generated ${DIAGRAM_TEMPLATES.length} diagram templates in ${OUTPUT}`);
