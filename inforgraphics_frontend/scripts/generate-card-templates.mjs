import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, "..");
const OUTPUT = path.join(ROOT, "public", "templates", "cards");
const CATALOG_PATH = path.join(OUTPUT, "catalog.json");
const SAMPLE_SLOTS_PATH = path.join(
  ROOT,
  "lib",
  "templates",
  "cards",
  "generatedSampleSlots.json"
);

const PRESETS = ["linkedin_1_1", "linkedin_4_5"];

const text = (tag, className, slotName, extra = "") =>
  `<${tag} class="${className}" data-slot="${slotName}" data-type="text"${extra}>{{${slotName}}}</${tag}>`;

const container = (className, content, extraAttrs = "") =>
  `<div class="${className}" data-type="container"${extraAttrs}>${content}</div>`;

const pyramidCheck = (slot, extraAttrs = "") =>
  `<div class="crd-pyramid-check" data-type="container"${extraAttrs}><div class="crd-pyramid-checkbox" aria-hidden="true"></div>${text("span", "crd-pyramid-check-text", slot)}</div>`;

const trackItem = (slot) =>
  container(
    "crd-track-item",
    `<div class="crd-track-arrow" aria-hidden="true"></div>${text("div", "crd-track-item-text", slot)}`
  );

const statItem = (index) =>
  container(
    "crd-stat-item",
    [
      text("div", "crd-badge", `item${index}Number`),
      container(
        "",
        [
          text("h4", "crd-item-title", `item${index}Title`),
          text("p", "crd-item-body", `item${index}Body`),
        ].join("")
      ),
    ].join(""),
    ` data-item-index="${index - 1}"`
  );

const lotteryItem = (index) =>
  container(
    "crd-lottery-item",
    [text("div", "crd-number", `item${index}Number`), text("div", "", `item${index}Text`)].join(""),
    ` data-item-index="${index - 1}"`
  );

const rankRow = (index) =>
  `<tr data-item-index="${index - 1}"><td data-slot="row${index}Label" data-type="text">{{row${index}Label}}</td><td class="crd-percent" data-slot="row${index}Value" data-type="text">{{row${index}Value}}</td></tr>`;

const gridBox = (index) =>
  text("div", "crd-grid-box", `cell${index}`);

const featureCell = (index) =>
  text("div", "crd-feature", `feature${index}`);

const stepCell = (index) =>
  container(
    "crd-step",
    [text("div", "crd-step-number", `step${index}Number`), text("div", "", `step${index}Text`)].join(""),
    ` data-item-index="${index - 1}"`
  );

const SPOTLIGHT_TONES = ["coral", "mint", "sage"];

const spotlightTile = (index) =>
  container(
    `crd-spotlight-tile crd-spotlight-tile--${SPOTLIGHT_TONES[index - 1] ?? "sage"}`,
    [
      text("span", "crd-spotlight-icon", `feature${index}Icon`, ` data-zone="icon" aria-hidden="true"`),
      text("p", "crd-spotlight-body", `feature${index}Body`),
    ].join(""),
    ` data-item-index="${index - 1}"`
  );

const processTopStep = (index) =>
  container(
    "crd-process-top-step",
    [
      text("div", "crd-process-top-badge", `step${index}Number`, ` data-zone="icon"`),
      text("h4", "crd-process-top-title", `step${index}Title`),
      text("p", "crd-process-top-body", `step${index}Body`),
    ].join(""),
    ` data-item-index="${index - 1}"`
  );

const gutterStatItem = (index) =>
  container(
    "crd-gutter-stat-item",
    [
      text("div", "crd-gutter-icon", `item${index}GutterIcon`, ` data-zone="icon" aria-hidden="true"`),
      container(
        "crd-gutter-stat-content",
        [
          text("div", "crd-badge", `item${index}Number`),
          container(
            "crd-gutter-stat-text",
            [
              text("span", "crd-item-lead", `item${index}Lead`),
              text("span", "crd-item-body", `item${index}Body`),
            ].join("")
          ),
        ].join("")
      ),
    ].join(""),
    ` data-item-index="${index - 1}"`
  );

const getRootClass = (id) => {
  const match = id.match(/^crd-\d+/);
  return match ? match[0] : id;
};

/** Card templates extracted from cards_templates1.html */
const CARD_TEMPLATES = [
  {
    id: "crd-01-stat-list",
    group: "1",
    name: "Stat List Card",
    description: "Header band plus numbered insight rows with title and body (Type 1).",
    sourceType: 1,
    accent: "sage",
    infoFormat: "stat_list",
    tags: ["statistics", "list", "numbered", "insights"],
    requiredSlots: [
      "headerTitle",
      "item1Number",
      "item1Title",
      "item1Body",
      "item2Number",
      "item2Title",
      "item2Body",
      "item3Number",
      "item3Title",
      "item3Body",
    ],
    optionalSlots: [],
    html: () =>
      `<article class="crd crd-01" data-template-id="crd-01-stat-list" data-section="card" data-accent="sage" data-info-format="stat_list">${text("div", "crd-header", "headerTitle")}${container("crd-body", [1, 2, 3].map(statItem).join(""))}</article>`,
  },
  {
    id: "crd-02-rules-list",
    group: "2",
    name: "Rules List Card",
    description: "Coral-accent rules card with numbered title + body rows (Type 2).",
    sourceType: 2,
    accent: "coral",
    infoFormat: "stat_list",
    tags: ["rules", "list", "numbered", "guidelines"],
    requiredSlots: [
      "headerTitle",
      "item1Number",
      "item1Title",
      "item1Body",
      "item2Number",
      "item2Title",
      "item2Body",
    ],
    optionalSlots: [],
    html: () =>
      `<article class="crd crd-02" data-template-id="crd-02-rules-list" data-section="card" data-accent="coral" data-info-format="stat_list">${text("div", "crd-header", "headerTitle")}${container("crd-body", [1, 2].map(statItem).join(""))}</article>`,
  },
  {
    id: "crd-03-ranking-table",
    group: "3",
    name: "Ranking Table Card",
    description: "Teal header with two-column ranking table and percentage values (Type 3).",
    sourceType: 3,
    accent: "teal",
    infoFormat: "ranking_table",
    tags: ["table", "ranking", "percent", "comparison"],
    requiredSlots: [
      "headerTitle",
      "col1Header",
      "col2Header",
      "row1Label",
      "row1Value",
      "row2Label",
      "row2Value",
      "row3Label",
      "row3Value",
    ],
    optionalSlots: [],
    html: () =>
      `<article class="crd crd-03" data-template-id="crd-03-ranking-table" data-section="card" data-accent="teal" data-info-format="ranking_table">${text("div", "crd-header", "headerTitle")}${container(
        "crd-body",
        `<table class="crd-rank-table" data-type="container"><thead><tr><th data-slot="col1Header" data-type="text">{{col1Header}}</th><th data-slot="col2Header" data-type="text">{{col2Header}}</th></tr></thead><tbody>${[1, 2, 3].map(rankRow).join("")}</tbody></table>`
      )}</article>`,
  },
  {
    id: "crd-04-lottery-list",
    group: "4",
    name: "Lottery List Card",
    description: "Numbered circular badges with single-line labels (Type 4).",
    sourceType: 4,
    accent: "sage",
    infoFormat: "lottery_list",
    tags: ["list", "numbered", "compact", "percentages"],
    requiredSlots: [
      "headerTitle",
      "item1Number",
      "item1Text",
      "item2Number",
      "item2Text",
      "item3Number",
      "item3Text",
    ],
    optionalSlots: [],
    html: () =>
      `<article class="crd crd-04" data-template-id="crd-04-lottery-list" data-section="card" data-accent="sage" data-info-format="lottery_list">${text("div", "crd-header", "headerTitle")}${container("crd-body", [1, 2, 3].map(lotteryItem).join(""))}</article>`,
  },
  {
    id: "crd-05-formula-grid",
    group: "5",
    name: "Formula Grid Card",
    description: "2×2 concept grid with full-width formula row (Type 5).",
    sourceType: 5,
    accent: "orange",
    infoFormat: "formula_grid",
    tags: ["grid", "formula", "framework", "process"],
    requiredSlots: ["headerTitle", "cell1", "cell2", "cell3", "cell4", "formula"],
    optionalSlots: [],
    html: () =>
      `<article class="crd crd-05" data-template-id="crd-05-formula-grid" data-section="card" data-accent="orange" data-info-format="formula_grid">${text("div", "crd-header", "headerTitle")}${container(
        "crd-body",
        container("crd-formula-grid", [1, 2, 3, 4].map(gridBox).join("") + text("div", "crd-grid-box crd-formula", "formula"))
      )}</article>`,
  },
  {
    id: "crd-06-feature-row",
    group: "6",
    name: "Feature Row Card",
    description: "Three equal feature tiles in a horizontal row (Type 6).",
    sourceType: 6,
    accent: "orange",
    infoFormat: "feature_row",
    tags: ["feature", "grid", "row", "multipliers"],
    requiredSlots: ["headerTitle", "feature1", "feature2", "feature3"],
    optionalSlots: [],
    html: () =>
      `<article class="crd crd-06" data-template-id="crd-06-feature-row" data-section="card" data-accent="orange" data-info-format="feature_row">${text("div", "crd-header", "headerTitle")}${container("crd-body", container("crd-feature-row", [1, 2, 3].map(featureCell).join("")))}</article>`,
  },
  {
    id: "crd-07-process-steps",
    group: "7",
    name: "Process Steps Card",
    description: "Four numbered process steps in a row (Type 7).",
    sourceType: 7,
    accent: "coral",
    infoFormat: "process_steps",
    tags: ["process", "steps", "workflow", "numbered"],
    requiredSlots: [
      "headerTitle",
      "step1Number",
      "step1Text",
      "step2Number",
      "step2Text",
      "step3Number",
      "step3Text",
      "step4Number",
      "step4Text",
    ],
    optionalSlots: [],
    html: () =>
      `<article class="crd crd-07" data-template-id="crd-07-process-steps" data-section="card" data-accent="coral" data-info-format="process_steps">${text("div", "crd-header", "headerTitle")}${container("crd-body", container("crd-steps", [1, 2, 3, 4].map(stepCell).join("")))}</article>`,
  },
  {
    id: "crd-08-comment-multipliers",
    group: "8",
    name: "Comment Multipliers",
    description:
      "Three pastel feature tiles with replaceable star icon and body copy (card_template2.html #1).",
    sourceType: 8,
    sourceRef: "card_template2.html#comment-multipliers",
    accent: "orange",
    infoFormat: "feature_icon_spotlight",
    tags: ["feature", "icon", "comments", "three-column", "multipliers"],
    requiredSlots: [
      "headerTitle",
      "feature1Body",
      "feature2Body",
      "feature3Body",
    ],
    optionalSlots: ["feature1Icon", "feature2Icon", "feature3Icon"],
    html: () =>
      `<article class="crd crd-v2 crd-08 crd--comment-multipliers" data-template-id="crd-08-comment-multipliers" data-section="card" data-accent="orange" data-info-format="feature_icon_spotlight">${text("div", "crd-v2-header", "headerTitle")}${container(
        "crd-v2-body",
        container(
          "crd-multipliers-grid",
          [
            ["pink", 1],
            ["teal", 2],
            ["sage", 3],
          ]
            .map(
              ([tone, i]) =>
                container(
                  `crd-multiplier-box crd-multiplier-box--${tone}`,
                  [
                    text("div", "crd-star-icon", `feature${i}Icon`, ` data-zone="icon" aria-hidden="true"`),
                    text("p", "crd-multiplier-body", `feature${i}Body`),
                  ].join(""),
                  ` data-item-index="${i - 1}"`
                )
            )
            .join("")
        )
      )}</article>`,
  },
  {
    id: "crd-09-outlier-post",
    group: "9",
    name: "Outlier Post Steps",
    description:
      "Four process columns with top badge, bold title, and body (card_template2.html #2).",
    sourceType: 9,
    sourceRef: "card_template2.html#outlier-post",
    accent: "coral",
    infoFormat: "process_top_badge",
    tags: ["process", "steps", "outlier", "workflow", "education"],
    requiredSlots: [
      "headerTitle",
      "step1Number",
      "step1Title",
      "step1Body",
      "step2Number",
      "step2Title",
      "step2Body",
      "step3Number",
      "step3Title",
      "step3Body",
      "step4Number",
      "step4Title",
      "step4Body",
    ],
    optionalSlots: [],
    html: () =>
      `<article class="crd crd-v2 crd-09 crd--outlier-post" data-template-id="crd-09-outlier-post" data-section="card" data-accent="coral" data-info-format="process_top_badge">${text("div", "crd-v2-header", "headerTitle")}${container(
        "crd-v2-body",
        container(
          "crd-outlier-grid",
          [1, 2, 3, 4]
            .map(
              (i) =>
                container(
                  "crd-outlier-step",
                  [
                    text("div", "crd-outlier-number", `step${i}Number`, ` data-zone="icon"`),
                    text("strong", "crd-outlier-title", `step${i}Title`),
                    text("p", "crd-outlier-body", `step${i}Body`),
                  ].join(""),
                  ` data-item-index="${i - 1}"`
                )
            )
            .join("")
        )
      )}</article>`,
  },
  {
    id: "crd-10-state-linkedin",
    group: "10",
    name: "State Of LinkedIn",
    description:
      "Green header card with left replaceable gutter icons and numbered stat rows (card_template2.html #3).",
    sourceType: 10,
    sourceRef: "card_template2.html#state-of-linkedin",
    accent: "sage",
    infoFormat: "stat_icon_gutter",
    tags: ["statistics", "icon", "gutter", "linkedin", "insights"],
    requiredSlots: [
      "headerTitle",
      "item1GutterIcon",
      "item1Number",
      "item1Lead",
      "item1Body",
      "item2GutterIcon",
      "item2Number",
      "item2Lead",
      "item2Body",
      "item3GutterIcon",
      "item3Number",
      "item3Lead",
      "item3Body",
      "item4GutterIcon",
      "item4Number",
      "item4Lead",
      "item4Body",
      "item5GutterIcon",
      "item5Number",
      "item5Lead",
      "item5Body",
    ],
    optionalSlots: [],
    html: () =>
      `<article class="crd crd-v2 crd-10 crd--state-linkedin" data-template-id="crd-10-state-linkedin" data-section="card" data-accent="sage" data-info-format="stat_icon_gutter">${text("div", "crd-v2-header", "headerTitle")}${container(
        "crd-v2-body",
        container(
          "crd-state-content",
          container(
            "crd-graphics-column",
            [1, 2, 3, 4, 5]
              .map((i) =>
                text("div", "crd-gutter-icon-slot", `item${i}GutterIcon`, ` data-zone="icon" data-gutter-index="${i - 1}"`)
              )
              .join("")
          ) +
            container(
              "crd-rows-column",
              [1, 2, 3, 4, 5]
                .map(
                  (i) =>
                    container(
                      "crd-data-row",
                      [
                        text("div", "crd-row-number", `item${i}Number`),
                        container(
                          "crd-data-text",
                          [
                            text("span", "crd-data-lead", `item${i}Lead`),
                            text("span", "crd-data-body", `item${i}Body`),
                          ].join("")
                        ),
                      ].join(""),
                      ` data-item-index="${i - 1}"`
                    )
                )
                .join("")
            )
        )
      )}</article>`,
  },
  {
    id: "crd-11-timeline-workflow",
    group: "11",
    name: "Timeline Workflow",
    description:
      "Horizontal timeline with dashed connector, icon circles, and stacked title/body subcards (card_template3.html #1). Extensible via nodes[] array.",
    sourceType: 11,
    sourceRef: "card_template3.html#timeline-workflow",
    accent: "coral",
    infoFormat: "timeline_workflow",
    tags: ["timeline", "workflow", "process", "repeatable", "icons"],
    requiredSlots: [],
    optionalSlots: ["headerTitle"],
    repeatable: {
      nodes: {
        min: 2,
        max: 8,
        itemSlots: {
          required: ["title", "body"],
          optional: ["icon"],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v3 crd-11 crd--timeline-workflow" data-template-id="crd-11-timeline-workflow" data-section="card" data-accent="coral" data-info-format="timeline_workflow">${container(
        "crd-timeline-track",
        `{{#nodes}}${container(
          "crd-timeline-node",
          [
            text("div", "crd-timeline-icon", "icon", ` data-zone="icon"`),
            container(
              "crd-timeline-block",
              [
                text("div", "crd-timeline-block-title", "title"),
                text("p", "crd-timeline-block-desc", "body"),
              ].join("")
            ),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/nodes}}`
      )}</article>`,
  },
  {
    id: "crd-12-app-integration-list",
    group: "12",
    name: "App Integration List",
    description:
      "Logo + index + name + badge + description rows (card_template3.html #2). Extensible via apps[] array.",
    sourceType: 12,
    sourceRef: "card_template3.html#app-integration-list",
    accent: "teal",
    infoFormat: "app_integration_list",
    tags: ["apps", "integrations", "list", "repeatable", "icons"],
    requiredSlots: [],
    optionalSlots: ["headerTitle"],
    repeatable: {
      apps: {
        min: 1,
        max: 8,
        itemSlots: {
          required: ["number", "name", "badge", "body"],
          optional: ["icon"],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v3 crd-12 crd--app-integration-list" data-template-id="crd-12-app-integration-list" data-section="card" data-accent="teal" data-info-format="app_integration_list">${container(
        "crd-app-list",
        `{{#apps}}${container(
          "crd-app-row",
          [
            text("div", "crd-app-logo", "icon", ` data-zone="icon"`),
            container(
              "crd-app-details",
              [
                container(
                  "crd-app-meta-header",
                  [
                    container(
                      "crd-app-meta-wrap",
                      [
                        text("span", "crd-app-index", "number"),
                        text("span", "crd-app-name", "name"),
                      ].join("")
                    ),
                    text("span", "crd-app-badge", "badge"),
                  ].join("")
                ),
                text("p", "crd-app-info", "body"),
              ].join("")
            ),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/apps}}`
      )}</article>`,
  },
  {
    id: "crd-13-ai-citation-rules",
    group: "13",
    name: "AI Citation Rules",
    description:
      "Forest-green header with gradient rule subcards (card_template3.html #3). Extensible via rules[] array.",
    sourceType: 13,
    sourceRef: "card_template3.html#ai-citation-rules",
    accent: "forest",
    infoFormat: "citation_rules",
    tags: ["rules", "citation", "ai", "repeatable", "gradient"],
    requiredSlots: ["headerTitle"],
    optionalSlots: [],
    repeatable: {
      rules: {
        min: 2,
        max: 8,
        itemSlots: {
          required: ["number", "title", "body"],
          optional: [],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v3 crd-13 crd--citation-rules" data-template-id="crd-13-ai-citation-rules" data-section="card" data-accent="forest" data-info-format="citation_rules">${text("div", "crd-citation-header", "headerTitle")}${container(
        "crd-rules-grid",
        `{{#rules}}${container(
          "crd-rule-box",
          [
            container(
              "crd-rule-header",
              [
                text("div", "crd-rule-counter", "number"),
                text("p", "crd-rule-title", "title"),
              ].join("")
            ),
            text("p", "crd-rule-body", "body"),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/rules}}`
      )}</article>`,
  },
  {
    id: "crd-14-significance-list",
    group: "14",
    name: "Significance List",
    description:
      "Warm banner header, intro text, and icon rows with title + body (card_template4.html #1). Extensible via items[] array.",
    sourceType: 14,
    sourceRef: "card_template4.html#significance-list",
    accent: "orange",
    infoFormat: "significance_list",
    tags: ["significance", "insights", "icons", "repeatable", "framework"],
    requiredSlots: ["headerTitle"],
    optionalSlots: ["introText"],
    repeatable: {
      items: {
        min: 2,
        max: 8,
        itemSlots: {
          required: ["title", "body"],
          optional: ["icon"],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v4 crd-14 crd--significance-list" data-template-id="crd-14-significance-list" data-section="card" data-accent="orange" data-info-format="significance_list">${text("div", "crd-sig-header", "headerTitle")}${text("p", "crd-sig-intro", "introText")}${container(
        "crd-sig-rows",
        `{{#items}}${container(
          "crd-sig-row",
          [
            text("div", "crd-sig-icon", "icon", ` data-zone="icon"`),
            container(
              "crd-sig-content",
              [
                text("strong", "crd-sig-title", "title"),
                text("span", "crd-sig-body", "body"),
              ].join("")
            ),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/items}}`
      )}</article>`,
  },
  {
    id: "crd-15-perspective-split",
    group: "15",
    name: "Perspective Split",
    description:
      "Side label with two-column comparison cells and tone bullets (card_template4.html #2). Extensible via items[] array.",
    sourceType: 15,
    sourceRef: "card_template4.html#perspective-split",
    accent: "sage",
    infoFormat: "perspective_split",
    tags: ["perspective", "comparison", "split", "repeatable"],
    requiredSlots: ["labelText"],
    optionalSlots: [],
    repeatable: {
      items: {
        min: 2,
        max: 4,
        itemSlots: {
          required: ["body"],
          optional: ["tone"],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v4 crd-15 crd--perspective-split" data-template-id="crd-15-perspective-split" data-section="card" data-accent="sage" data-info-format="perspective_split">${text("div", "crd-perspective-label", "labelText")}${container(
        "crd-perspective-grid",
        `{{#items}}${container(
          "crd-perspective-cell",
          `<div class="crd-bullet-dot" aria-hidden="true"></div>${text("div", "", "body")}`,
          ` data-tone="{{tone}}" data-item-index="{{@index0}}"`
        )}{{/items}}`
      )}</article>`,
  },
  {
    id: "crd-16-before-after-workflow",
    group: "16",
    name: "Before After Workflow",
    description:
      "Side-by-side before/after panels with status badges and chevron separator (card_template4.html #3).",
    sourceType: 16,
    sourceRef: "card_template4.html#before-after-workflow",
    accent: "sage",
    infoFormat: "before_after",
    tags: ["before-after", "workflow", "comparison", "transformation"],
    requiredSlots: [
      "beforeTitle",
      "beforeBadge",
      "beforeBody",
      "afterTitle",
      "afterBadge",
      "afterBody",
    ],
    optionalSlots: [],
    html: () =>
      `<article class="crd crd-v4 crd-16 crd--before-after" data-template-id="crd-16-before-after-workflow" data-section="card" data-accent="sage" data-info-format="before_after">${container(
        "crd-workflow-panel crd-workflow-panel--before",
        [
          container(
            "crd-workflow-header",
            [
              text("div", "crd-status-badge", "beforeBadge"),
              text("div", "", "beforeTitle"),
            ].join("")
          ),
          text("p", "crd-workflow-body", "beforeBody"),
        ].join("")
      )}<div class="crd-workflow-arrows" aria-hidden="true"><div class="crd-workflow-chevron"></div><div class="crd-workflow-chevron"></div><div class="crd-workflow-chevron"></div></div>${container(
        "crd-workflow-panel crd-workflow-panel--after",
        [
          container(
            "crd-workflow-header",
            [
              text("div", "crd-status-badge", "afterBadge"),
              text("div", "", "afterTitle"),
            ].join("")
          ),
          text("p", "crd-workflow-body", "afterBody"),
        ].join("")
      )}</article>`,
  },
  {
    id: "crd-17-ship-grid",
    group: "17",
    name: "Ship Grid",
    description:
      "Blue banner with 2-column icon grid of shippable outputs (card_template5.html #1). Extensible via items[] array.",
    sourceType: 17,
    sourceRef: "card_template5.html#ship-grid",
    accent: "teal",
    infoFormat: "ship_grid",
    tags: ["ship", "grid", "outputs", "icons", "repeatable"],
    requiredSlots: ["headerTitle"],
    optionalSlots: ["introText"],
    repeatable: {
      items: {
        min: 2,
        max: 8,
        itemSlots: {
          required: ["body"],
          optional: ["icon", "span"],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v5 crd-17 crd--ship-grid" data-template-id="crd-17-ship-grid" data-section="card" data-accent="teal" data-info-format="ship_grid">${text("div", "crd-ship-banner", "headerTitle")}${text("p", "crd-ship-intro", "introText")}${container(
        "crd-ship-grid",
        `{{#items}}${container(
          "crd-ship-item",
          [
            text("div", "crd-ship-icon", "icon", ` data-zone="icon"`),
            text("p", "crd-ship-body", "body"),
          ].join(""),
          ` data-span="{{span}}" data-item-index="{{@index0}}"`
        )}{{/items}}`
      )}</article>`,
  },
  {
    id: "crd-18-brand-setup-list",
    group: "18",
    name: "Brand Setup List",
    description:
      "Lime banner with numbered brand-guideline setup rows (card_template5.html #2). Extensible via items[] array.",
    sourceType: 18,
    sourceRef: "card_template5.html#brand-setup-list",
    accent: "sage",
    infoFormat: "brand_setup_list",
    tags: ["brand", "guidelines", "setup", "numbered", "repeatable"],
    requiredSlots: ["headerTitle"],
    optionalSlots: ["introText"],
    repeatable: {
      items: {
        min: 2,
        max: 8,
        itemSlots: {
          required: ["number", "title", "body"],
          optional: ["icon"],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v5 crd-18 crd--brand-setup" data-template-id="crd-18-brand-setup-list" data-section="card" data-accent="sage" data-info-format="brand_setup_list">${text("div", "crd-brand-banner", "headerTitle")}${text("p", "crd-brand-intro", "introText")}${container(
        "crd-brand-rows",
        `{{#items}}${container(
          "crd-brand-row",
          [
            text("div", "crd-brand-icon", "icon", ` data-zone="icon"`),
            container(
              "crd-brand-content",
              [
                container(
                  "crd-brand-title-line",
                  [
                    text("span", "crd-brand-num", "number"),
                    text("span", "crd-brand-title", "title"),
                  ].join("")
                ),
                text("p", "crd-brand-body", "body"),
              ].join("")
            ),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/items}}`
      )}</article>`,
  },
  {
    id: "crd-19-ranked-columns",
    group: "19",
    name: "Ranked Columns",
    description:
      "Purple banner with ranked use-case columns, stars, and scores (card_template5.html #3). Extensible via columns[] array.",
    sourceType: 19,
    sourceRef: "card_template5.html#ranked-columns",
    accent: "coral",
    infoFormat: "ranked_columns",
    tags: ["ranked", "columns", "stars", "scores", "repeatable"],
    requiredSlots: ["headerTitle"],
    optionalSlots: ["introText"],
    repeatable: {
      columns: {
        min: 2,
        max: 8,
        itemSlots: {
          required: ["number", "title", "body", "stars", "score"],
          optional: [],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v5 crd-19 crd--ranked-columns" data-template-id="crd-19-ranked-columns" data-section="card" data-accent="coral" data-info-format="ranked_columns">${text("div", "crd-ranked-banner", "headerTitle")}${text("p", "crd-ranked-intro", "introText")}${container(
        "crd-ranked-grid",
        `{{#columns}}${container(
          "crd-ranked-col",
          [
            container(
              "crd-ranked-col-header",
              [
                text("span", "crd-ranked-num", "number"),
                text("span", "crd-ranked-title", "title"),
              ].join("")
            ),
            text("p", "crd-ranked-desc", "body"),
            container(
              "crd-ranked-footer",
              [
                text("div", "crd-stars", "stars"),
                text("div", "crd-score", "score"),
              ].join("")
            ),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/columns}}`
      )}</article>`,
  },
  {
    id: "crd-20-dept-module",
    group: "20",
    name: "Dept Module",
    description:
      "Compact dept card with badge, use-when block, and direct-report rows (card_template6.html #1). Extensible via reports[] array.",
    sourceType: 20,
    sourceRef: "card_template6.html#dept-module",
    accent: "sage",
    infoFormat: "dept_module",
    tags: ["dept", "module", "org-chart", "repeatable", "compact"],
    requiredSlots: ["badgeText", "title", "description", "useWhenText"],
    optionalSlots: ["useWhenLabel", "reportsDividerLabel"],
    repeatable: {
      reports: {
        min: 1,
        max: 8,
        itemSlots: {
          required: ["title", "body"],
          optional: ["icon"],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v6 crd-20 crd--dept-module" data-template-id="crd-20-dept-module" data-section="card" data-accent="sage" data-info-format="dept_module">${text("div", "crd-dept-badge", "badgeText")}${text("h2", "crd-dept-title", "title")}${text("p", "crd-dept-desc", "description")}${container(
        "crd-use-when",
        [
          text("strong", "crd-use-when-label", "useWhenLabel"),
          text("em", "crd-use-when-text", "useWhenText"),
        ].join(" ")
      )}${container("crd-reports-divider", text("span", "", "reportsDividerLabel"))}${container(
        "crd-reports-list",
        `{{#reports}}${container(
          "crd-report-row",
          [
            text("div", "crd-report-icon", "icon", ` data-zone="icon"`),
            container(
              "crd-report-text",
              [
                text("strong", "crd-report-title", "title"),
                text("span", "crd-report-body", "body"),
              ].join("")
            ),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/reports}}`
      )}</article>`,
  },
  {
    id: "crd-21-profile-spotlight",
    group: "21",
    name: "Profile Spotlight",
    description:
      "Compact profile hero with icon, title, and body (card_template6.html #2).",
    sourceType: 21,
    sourceRef: "card_template6.html#profile-spotlight",
    accent: "sage",
    infoFormat: "profile_spotlight",
    tags: ["profile", "hero", "spotlight", "compact"],
    requiredSlots: ["headerTitle", "bodyText"],
    optionalSlots: ["headerIcon"],
    html: () =>
      `<article class="crd crd-v6 crd-21 crd--profile-spotlight" data-template-id="crd-21-profile-spotlight" data-section="card" data-accent="sage" data-info-format="profile_spotlight">${text("div", "crd-profile-icon", "headerIcon", ` data-zone="icon" aria-hidden="true"`)}${text("h2", "crd-profile-title", "headerTitle")}${text("p", "crd-profile-body", "bodyText")}</article>`,
  },
  {
    id: "crd-22-inside-split",
    group: "22",
    name: "Inside Split",
    description:
      "Banner with hero panel and checklist rows (card_template6.html #3). Extensible via items[] array.",
    sourceType: 22,
    sourceRef: "card_template6.html#inside-split",
    accent: "orange",
    infoFormat: "inside_split",
    tags: ["inside", "split", "checklist", "repeatable", "toc"],
    requiredSlots: ["headerTitle", "heroNumber", "heroTitle"],
    optionalSlots: ["heroIcon"],
    repeatable: {
      items: {
        min: 1,
        max: 8,
        itemSlots: {
          required: ["label"],
          optional: [],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v6 crd-22 crd--inside-split" data-template-id="crd-22-inside-split" data-section="card" data-accent="orange" data-info-format="inside_split">${text("div", "crd-inside-banner", "headerTitle")}${container(
        "crd-inside-split",
        [
          container(
            "crd-inside-hero",
            [
              text("div", "crd-inside-hero-icon", "heroIcon", ` data-zone="icon" aria-hidden="true"`),
              container(
                "",
                [
                  text("div", "crd-inside-hero-num", "heroNumber"),
                  text("div", "crd-inside-hero-heading", "heroTitle"),
                ].join("")
              ),
            ].join("")
          ),
          container(
            "crd-inside-rows",
            `{{#items}}${container(
              "crd-inside-row",
              `<span class="crd-inside-chevron" aria-hidden="true"></span>${text("span", "", "label")}`,
              ` data-item-index="{{@index0}}"`
            )}{{/items}}`
          ),
        ].join("")
      )}</article>`,
  },
  {
    id: "crd-23-usecase-list",
    group: "23",
    name: "Use Case List",
    description:
      "Coral banner with count badge and numbered use-case rows with tone underlines (card_template7.html #1). Extensible via items[] array.",
    sourceType: 23,
    sourceRef: "card_template7.html#usecase-list",
    accent: "coral",
    infoFormat: "usecase_list",
    tags: ["use-cases", "numbered", "repeatable", "underlined"],
    requiredSlots: ["headerBadge", "headerTitle"],
    optionalSlots: [],
    repeatable: {
      items: {
        min: 2,
        max: 8,
        itemSlots: {
          required: ["number", "title", "body"],
          optional: ["tone"],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v7 crd-23 crd--usecase-list" data-template-id="crd-23-usecase-list" data-section="card" data-accent="coral" data-info-format="usecase_list">${container(
        "crd-usecase-banner",
        [
          text("span", "crd-usecase-banner-num", "headerBadge"),
          text("span", "", "headerTitle"),
        ].join("")
      )}${container(
        "crd-usecase-list",
        `{{#items}}${container(
          "crd-usecase-row",
          [
            text("span", "crd-usecase-num", "number"),
            container(
              "crd-usecase-content",
              [
                text("span", "crd-usecase-title", "title", ` data-tone="{{tone}}"`),
                text("p", "crd-usecase-body", "body"),
              ].join("")
            ),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/items}}`
      )}</article>`,
  },
  {
    id: "crd-24-pricing-spotlight",
    group: "24",
    name: "Pricing Spotlight",
    description:
      "Compact centered pricing tier card with accent top border (card_template7.html #2).",
    sourceType: 24,
    sourceRef: "card_template7.html#pricing-spotlight",
    accent: "coral",
    infoFormat: "pricing_spotlight",
    tags: ["pricing", "tier", "spotlight", "compact"],
    requiredSlots: ["headerTitle", "bodyText"],
    optionalSlots: [],
    html: () =>
      `<article class="crd crd-v7 crd-24 crd--pricing-spotlight" data-template-id="crd-24-pricing-spotlight" data-section="card" data-accent="coral" data-info-format="pricing_spotlight">${text("h2", "crd-pricing-title", "headerTitle")}${text("p", "crd-pricing-body", "bodyText")}</article>`,
  },
  {
    id: "crd-25-capability-matrix",
    group: "25",
    name: "Capability Matrix",
    description:
      "Three-column use-case / model / verdict matrix rows (card_template7.html #3). Extensible via rows[] array.",
    sourceType: 25,
    sourceRef: "card_template7.html#capability-matrix",
    accent: "teal",
    infoFormat: "capability_matrix",
    tags: ["matrix", "comparison", "models", "repeatable"],
    requiredSlots: [],
    optionalSlots: [],
    repeatable: {
      rows: {
        min: 2,
        max: 8,
        itemSlots: {
          required: ["usecase", "model", "verdict"],
          optional: [],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v7 crd-25 crd--capability-matrix" data-template-id="crd-25-capability-matrix" data-section="card" data-accent="teal" data-info-format="capability_matrix">${container(
        "crd-matrix-wrap",
        `{{#rows}}${container(
          "crd-matrix-row",
          [
            container(
              "crd-matrix-usecase",
              `<span class="crd-matrix-chevron" aria-hidden="true"></span>${text("span", "", "usecase")}`
            ),
            text("div", "crd-matrix-model", "model"),
            text("div", "crd-matrix-verdict", "verdict"),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/rows}}`
      )}</article>`,
  },
  {
    id: "crd-26-learning-directory",
    group: "26",
    name: "Learning Directory",
    description:
      "Directory index rows with number pill, title, body, link, and icon badge (card_template8.html #1). Extensible via entries[] array.",
    sourceType: 26,
    sourceRef: "card_template8.html#learning-directory",
    accent: "sage",
    infoFormat: "learning_directory",
    tags: ["directory", "index", "links", "repeatable", "resources"],
    requiredSlots: [],
    optionalSlots: [],
    repeatable: {
      entries: {
        min: 2,
        max: 8,
        itemSlots: {
          required: ["number", "title", "body", "linkUrl"],
          optional: ["icon", "tone"],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v8 crd-26 crd--learning-directory" data-template-id="crd-26-learning-directory" data-section="card" data-accent="sage" data-info-format="learning_directory">${container(
        "crd-dir-list",
        `{{#entries}}${container(
          "crd-dir-row",
          [
            text("div", "crd-dir-num", "number", ` data-tone="{{tone}}"`),
            container(
              "crd-dir-content",
              [
                text("h3", "crd-dir-title", "title"),
                text("p", "crd-dir-body", "body"),
                text("span", "crd-dir-link", "linkUrl"),
              ].join("")
            ),
            container(
              "crd-dir-badge",
              text("span", "crd-dir-icon", "icon", ` data-zone="icon"`),
              ` data-tone="{{tone}}"`
            ),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/entries}}`
      )}</article>`,
  },
  {
    id: "crd-27-status-panel",
    group: "27",
    name: "Status Panel",
    description:
      "Numbered header strip with positive/negative status action boxes (card_template8.html #2). Extensible via items[] array.",
    sourceType: 27,
    sourceRef: "card_template8.html#status-panel",
    accent: "coral",
    infoFormat: "status_panel",
    tags: ["status", "do-dont", "panel", "repeatable"],
    requiredSlots: ["headerBadge", "headerTitle"],
    optionalSlots: [],
    repeatable: {
      items: {
        min: 2,
        max: 6,
        itemSlots: {
          required: ["badge", "body"],
          optional: ["tone"],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v8 crd-27 crd--status-panel" data-template-id="crd-27-status-panel" data-section="card" data-accent="coral" data-info-format="status_panel">${container(
        "crd-status-header",
        [
          text("span", "crd-status-num", "headerBadge"),
          text("span", "", "headerTitle"),
        ].join("")
      )}${container(
        "crd-status-list",
        `{{#items}}${container(
          "crd-status-box",
          [
            text("div", "crd-status-dot", "badge"),
            text("div", "crd-status-body", "body"),
          ].join(""),
          ` data-tone="{{tone}}" data-item-index="{{@index0}}"`
        )}{{/items}}`
      )}</article>`,
  },
  {
    id: "crd-28-citation-blueprint",
    group: "28",
    name: "Citation Blueprint",
    description:
      "Timed action blueprint with steps, tool logos, and footer note (card_template8.html #3). Extensible via steps[] and tools[] arrays.",
    sourceType: 28,
    sourceRef: "card_template8.html#citation-blueprint",
    accent: "teal",
    infoFormat: "citation_blueprint",
    tags: ["blueprint", "citation", "steps", "tools", "repeatable"],
    requiredSlots: ["headerTitle", "timeBadge", "introText", "footerText"],
    optionalSlots: ["toolsSectionTitle"],
    repeatable: {
      steps: {
        min: 2,
        max: 6,
        itemSlots: {
          required: ["duration", "body"],
          optional: [],
        },
      },
      tools: {
        min: 2,
        max: 8,
        itemSlots: {
          required: ["iconText", "label"],
          optional: ["tone"],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v8 crd-28 crd--citation-blueprint" data-template-id="crd-28-citation-blueprint" data-section="card" data-accent="teal" data-info-format="citation_blueprint">${container(
        "crd-blueprint-header",
        [
          text("span", "crd-blueprint-title", "headerTitle"),
          text("span", "crd-blueprint-time", "timeBadge"),
        ].join("")
      )}${text("p", "crd-blueprint-intro", "introText")}${container(
        "crd-blueprint-steps",
        `{{#steps}}${container(
          "crd-blueprint-step",
          [
            text("span", "crd-blueprint-pill", "duration"),
            `<span class="crd-blueprint-arrow" aria-hidden="true"></span>`,
            text("p", "crd-blueprint-step-body", "body"),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/steps}}`
      )}${text("div", "crd-blueprint-tools-title", "toolsSectionTitle")}${container(
        "crd-blueprint-tools",
        `{{#tools}}${container(
          "crd-blueprint-tool",
          [
            text("div", "crd-blueprint-tool-square", "iconText", ` data-tone="{{tone}}"`),
            text("span", "", "label"),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/tools}}`
      )}${container(
        "crd-blueprint-footer",
        [
          `<div class="crd-blueprint-footer-icon" aria-hidden="true"></div>`,
          text("div", "", "footerText"),
        ].join("")
      )}</article>`,
  },
  {
    id: "crd-29-biz-model-split",
    group: "29",
    name: "Business Model Split",
    description:
      "Two-column business model panels with checklist rows (card_template9.html #1). Extensible via panels[] array.",
    sourceType: 29,
    sourceRef: "card_template9.html#biz-model-split",
    accent: "orange",
    infoFormat: "biz_model_split",
    tags: ["business-model", "split", "checklist", "repeatable"],
    requiredSlots: ["headerTitle"],
    optionalSlots: [],
    repeatable: {
      panels: {
        min: 2,
        max: 4,
        itemSlots: {
          required: [
            "title",
            "row1Label",
            "row1Body",
            "row2Label",
            "row2Body",
            "row3Label",
            "row3Body",
          ],
          optional: [],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v9 crd-29 crd--biz-model-split" data-template-id="crd-29-biz-model-split" data-section="card" data-accent="orange" data-info-format="biz_model_split">${text("div", "crd-biz-banner", "headerTitle")}${container(
        "crd-biz-columns",
        `{{#panels}}${container(
          "crd-biz-panel",
          [
            text("h3", "crd-biz-panel-title", "title"),
            container(
              "crd-biz-checks",
              [
                container(
                  "crd-biz-check",
                  `<span class="crd-biz-check-icon" aria-hidden="true">✓</span>${container("crd-biz-check-body", [text("strong", "", "row1Label"), text("span", "crd-biz-check-text", "row1Body")].join(" "))}`
                ),
                container(
                  "crd-biz-check",
                  `<span class="crd-biz-check-icon" aria-hidden="true">✓</span>${container("crd-biz-check-body", [text("strong", "", "row2Label"), text("span", "crd-biz-check-text", "row2Body")].join(" "))}`
                ),
                container(
                  "crd-biz-check",
                  `<span class="crd-biz-check-icon" aria-hidden="true">✓</span>${container("crd-biz-check-body", [text("strong", "", "row3Label"), text("span", "crd-biz-check-text", "row3Body")].join(" "))}`
                ),
              ].join("")
            ),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/panels}}`
      )}</article>`,
  },
  {
    id: "crd-30-roadmap-timeline",
    group: "30",
    name: "Roadmap Timeline",
    description:
      "Green banner with horizontal roadmap step nodes (card_template9.html #2). Extensible via nodes[] array.",
    sourceType: 30,
    sourceRef: "card_template9.html#roadmap-timeline",
    accent: "sage",
    infoFormat: "roadmap_timeline",
    tags: ["roadmap", "timeline", "steps", "repeatable"],
    requiredSlots: ["headerTitle"],
    optionalSlots: [],
    repeatable: {
      nodes: {
        min: 2,
        max: 6,
        itemSlots: {
          required: ["stepLabel", "stageBadge", "title", "body"],
          optional: [],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v9 crd-30 crd--roadmap-timeline" data-template-id="crd-30-roadmap-timeline" data-section="card" data-accent="sage" data-info-format="roadmap_timeline">${text("div", "crd-roadmap-banner", "headerTitle")}${container(
        "crd-roadmap-track",
        `{{#nodes}}${container(
          "crd-roadmap-node",
          [
            container(
              "crd-roadmap-meta",
              [
                text("span", "crd-roadmap-step-label", "stepLabel"),
                text("span", "crd-roadmap-badge", "stageBadge"),
              ].join("")
            ),
            text("div", "crd-roadmap-title", "title"),
            text("div", "crd-roadmap-desc", "body"),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/nodes}}`
      )}</article>`,
  },
  {
    id: "crd-31-model-selection",
    group: "31",
    name: "Model Selection",
    description:
      "Compact model picker card with icon, description, and replace callout (card_template10.html #1).",
    sourceType: 31,
    sourceRef: "card_template10.html#model-selection",
    accent: "coral",
    infoFormat: "model_selection",
    tags: ["model", "selection", "compact", "callout"],
    requiredSlots: ["headerBadge", "headerTitle", "description", "replaceLabel", "replaceBody"],
    optionalSlots: ["headerIcon"],
    html: () =>
      `<article class="crd crd-v10 crd-31 crd--model-selection" data-template-id="crd-31-model-selection" data-section="card" data-accent="coral" data-info-format="model_selection">${container(
        "crd-model-header",
        [
          text("span", "crd-model-header-badge", "headerBadge"),
          text("span", "", "headerTitle"),
        ].join("")
      )}${container(
        "crd-model-split",
        [
          text("p", "crd-model-desc", "description"),
          text("div", "crd-model-icon", "headerIcon", ` data-zone="icon" aria-hidden="true"`),
        ].join("")
      )}${text("div", "crd-model-tag", "replaceLabel")}${text("div", "crd-model-replace", "replaceBody")}</article>`,
  },
  {
    id: "crd-32-funnel-pyramid",
    group: "32",
    name: "Funnel Pyramid",
    description:
      "Seven-layer funnel with checklist grid and wedge labels (card_template10.html #2). Extensible via layers[] array.",
    sourceType: 32,
    sourceRef: "card_template10.html#funnel-pyramid",
    accent: "sage",
    infoFormat: "funnel_pyramid",
    tags: ["funnel", "pyramid", "layers", "checklist", "repeatable"],
    requiredSlots: [],
    optionalSlots: [],
    repeatable: {
      layers: {
        min: 2,
        max: 8,
        itemSlots: {
          required: ["number", "title", "subtitle", "check1", "check2", "check3", "check4", "check5"],
          optional: ["tone", "check6", "check5Span"],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v10 crd-32 crd--funnel-pyramid" data-template-id="crd-32-funnel-pyramid" data-section="card" data-accent="sage" data-info-format="funnel_pyramid">${`{{#layers}}${container(
        "crd-pyramid-row",
        [
          container(
            "crd-pyramid-checklist",
            [
              pyramidCheck("check1"),
              pyramidCheck("check2"),
              pyramidCheck("check3"),
              pyramidCheck("check4"),
              pyramidCheck('check5', ` data-span="{{check5Span}}"`),
              pyramidCheck("check6"),
            ].join("")
          ),
          container(
            "crd-pyramid-wedge",
            [
              text("span", "crd-pyramid-wedge-num", "number"),
              text("span", "crd-pyramid-wedge-title", "title"),
              text("span", "crd-pyramid-wedge-desc", "subtitle"),
            ].join(""),
            ` data-tone="{{tone}}"`
          ),
        ].join(""),
        ` data-item-index="{{@index0}}"`
      )}{{/layers}}`}</article>`,
  },
  {
    id: "crd-33-io-matrix",
    group: "33",
    name: "Input Output Matrix",
    description:
      "Side-by-side inputs and outputs columns with arrow channel (card_template10.html #3). Extensible via inputs[] and outputs[] arrays.",
    sourceType: 33,
    sourceRef: "card_template10.html#io-matrix",
    accent: "sage",
    infoFormat: "io_matrix",
    tags: ["inputs", "outputs", "matrix", "repeatable"],
    requiredSlots: ["inputsTitle", "outputsTitle"],
    optionalSlots: [],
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
      `<article class="crd crd-v10 crd-33 crd--io-matrix" data-template-id="crd-33-io-matrix" data-section="card" data-accent="sage" data-info-format="io_matrix">${container(
        "",
        [
          text("div", "crd-io-header crd-io-header--inputs", "inputsTitle"),
          container(
            "crd-io-stack",
            `{{#inputs}}${container(
              "crd-io-row crd-io-row--input",
              [
                text("span", "crd-io-num", "number"),
                container(
                  "crd-io-content",
                  [
                    text("strong", "crd-io-content-title", "title"),
                    text("span", "", "body"),
                  ].join("")
                ),
                text("div", "crd-io-icon", "icon", ` data-zone="icon"`),
              ].join(""),
              ` data-item-index="{{@index0}}"`
            )}{{/inputs}}`
          ),
        ].join("")
      )}${container(
        "crd-io-arrows",
        `{{#inputs}}<div class="crd-io-arrow" aria-hidden="true">→</div>{{/inputs}}`
      )}${container(
        "",
        [
          text("div", "crd-io-header crd-io-header--outputs", "outputsTitle"),
          container(
            "crd-io-stack",
            `{{#outputs}}${container(
              "crd-io-row crd-io-row--output",
              [
                `<span class="crd-io-check" aria-hidden="true">✓</span>`,
                container(
                  "crd-io-content",
                  [
                    text("strong", "crd-io-content-title", "title"),
                    text("span", "", "body"),
                  ].join("")
                ),
              ].join(""),
              ` data-item-index="{{@index0}}"`
            )}{{/outputs}}`
          ),
        ].join("")
      )}</article>`,
  },
  {
    id: "crd-34-seo-comparison",
    group: "34",
    name: "SEO Comparison Grid",
    description:
      "Three-column SEO vs AEO vs GEO comparison with mock preview and metric rows (card_template10.html #4). Extensible via columns[] array.",
    sourceType: 34,
    sourceRef: "card_template10.html#seo-comparison",
    accent: "teal",
    infoFormat: "seo_comparison",
    tags: ["seo", "aeo", "geo", "comparison", "repeatable"],
    requiredSlots: [],
    optionalSlots: [],
    repeatable: {
      columns: {
        min: 2,
        max: 4,
        itemSlots: {
          required: [
            "acronym",
            "subtitle",
            "searchQuery",
            "previewText",
            "formula",
            "howItWorks1",
            "howItWorks2",
            "pros1",
            "pros2",
            "cons1",
            "cons2",
          ],
          optional: ["tone"],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v10 crd-34 crd--seo-comparison" data-template-id="crd-34-seo-comparison" data-section="card" data-accent="teal" data-info-format="seo_comparison">${container(
        "crd-seg-grid",
        [
          `<span class="crd-seg-vs crd-seg-vs--1" aria-hidden="true">VS</span>`,
          `<span class="crd-seg-vs crd-seg-vs--2" aria-hidden="true">VS</span>`,
          `{{#columns}}${container(
            "crd-seg-col",
            [
              container(
                "crd-seg-col-header",
                [
                  text("div", "crd-seg-acronym", "acronym"),
                  text("div", "crd-seg-subtitle", "subtitle"),
                ].join("")
              ),
              container(
                "crd-seg-mock",
                [
                  text("div", "crd-seg-mock-bar", "searchQuery"),
                  text("div", "crd-seg-mock-body", "previewText"),
                ].join("")
              ),
              text("div", "crd-seg-formula", "formula"),
              container(
                "",
                [
                  `<span class="crd-seg-section-label">How it works:</span>`,
                  container("crd-seg-row", `<span class="crd-seg-bullet" aria-hidden="true"></span>${text("span", "", "howItWorks1")}`),
                  container("crd-seg-row", `<span class="crd-seg-bullet" aria-hidden="true"></span>${text("span", "", "howItWorks2")}`),
                ].join("")
              ),
              container(
                "",
                [
                  `<span class="crd-seg-section-label crd-seg-section-label--pros">Pros:</span>`,
                  container("crd-seg-row", `<span class="crd-seg-bullet" aria-hidden="true"></span>${text("span", "", "pros1")}`),
                  container("crd-seg-row", `<span class="crd-seg-bullet" aria-hidden="true"></span>${text("span", "", "pros2")}`),
                ].join("")
              ),
              container(
                "",
                [
                  `<span class="crd-seg-section-label crd-seg-section-label--cons">Cons:</span>`,
                  container("crd-seg-row", `<span class="crd-seg-bullet" aria-hidden="true"></span>${text("span", "", "cons1")}`),
                  container("crd-seg-row", `<span class="crd-seg-bullet" aria-hidden="true"></span>${text("span", "", "cons2")}`),
                ].join("")
              ),
            ].join(""),
            ` data-tone="{{tone}}" data-item-index="{{@index0}}"`
          )}{{/columns}}`,
        ].join("")
      )}</article>`,
  },
  {
    id: "crd-35-domain-metrics",
    group: "35",
    name: "Domain Metrics",
    description:
      "Source domain performance rows with bar chart and percentage (card_template11.html #1). Extensible via rows[] array.",
    sourceType: 35,
    sourceRef: "card_template11.html#domain-metrics",
    accent: "sage",
    infoFormat: "domain_metrics",
    tags: ["metrics", "domains", "bar-chart", "repeatable"],
    requiredSlots: [],
    optionalSlots: [],
    repeatable: {
      rows: {
        min: 2,
        max: 8,
        itemSlots: {
          required: ["name", "barWidth", "value"],
          optional: ["icon", "tone"],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v11 crd-35 crd--domain-metrics" data-template-id="crd-35-domain-metrics" data-section="card" data-accent="sage" data-info-format="domain_metrics">${container(
        "crd-metrics-table",
        `{{#rows}}${container(
          "crd-metrics-row",
          [
            container(
              "crd-domain-cell",
              [
                text("div", "crd-domain-icon", "icon", ` data-zone="icon" data-tone="{{tone}}"`),
                text("span", "", "name"),
              ].join("")
            ),
            container("crd-bar-track", `<div class="crd-bar-fill" data-slot="barWidth" style="width: {{barWidth}}%"></div>`),
            text("div", "crd-metrics-value", "value"),
          ].join(""),
          ` data-item-index="{{@index0}}"`
        )}{{/rows}}`
      )}</article>`,
  },
  {
    id: "crd-36-dual-track",
    group: "36",
    name: "Dual Track Strategy",
    description:
      "Global badge with two strategy track columns and checklist items (card_template11.html #2). Extensible via tracks[] array.",
    sourceType: 36,
    sourceRef: "card_template11.html#dual-track",
    accent: "sage",
    infoFormat: "dual_track",
    tags: ["strategy", "dual-track", "comparison", "repeatable"],
    requiredSlots: ["globalBadge"],
    optionalSlots: [],
    repeatable: {
      tracks: {
        min: 2,
        max: 4,
        itemSlots: {
          required: ["title", "description", "triggerTitle", "item1", "item2", "item3", "footerMetric"],
          optional: ["tone", "item4"],
        },
      },
    },
    html: () =>
      `<article class="crd crd-v11 crd-36 crd--dual-track" data-template-id="crd-36-dual-track" data-section="card" data-accent="sage" data-info-format="dual_track">${container(
        "crd-track-root",
        [
          text("div", "crd-track-global-badge", "globalBadge"),
          `<div class="crd-track-bracket" aria-hidden="true"></div>`,
          container(
            "crd-track-grid",
            `{{#tracks}}${container(
              "crd-track-col",
              [
                text("div", "crd-track-banner", "title"),
                text("p", "crd-track-desc", "description"),
                text("div", "crd-track-trigger", "triggerTitle"),
                container(
                  "crd-track-items",
                  [trackItem("item1"), trackItem("item2"), trackItem("item3"), trackItem("item4")].join("")
                ),
                text("div", "crd-track-footer", "footerMetric"),
              ].join(""),
              ` data-tone="{{tone}}" data-item-index="{{@index0}}"`
            )}{{/tracks}}`
          ),
        ].join("")
      )}</article>`,
  },
  {
    id: "crd-37-audit-sheet",
    group: "37",
    name: "Audit Sheet",
    description:
      "Technical audit panel with warnings, checklist, and score bands (card_template11.html #3). Extensible via warningsLeft[], warningsRight[], checks[], scoreBands[] arrays.",
    sourceType: 37,
    sourceRef: "card_template11.html#audit-sheet",
    accent: "sage",
    infoFormat: "audit_sheet",
    tags: ["audit", "checklist", "warnings", "score", "repeatable"],
    requiredSlots: ["headerBadge", "headerTitle", "headerSubtitle", "scoreOutputLabel"],
    optionalSlots: ["scoreValue"],
    repeatable: {
      warningsLeft: {
        min: 1,
        max: 4,
        itemSlots: { required: ["body"], optional: [] },
      },
      warningsRight: {
        min: 1,
        max: 4,
        itemSlots: { required: ["body"], optional: [] },
      },
      checks: {
        min: 2,
        max: 8,
        itemSlots: { required: ["body"], optional: [] },
      },
      scoreBands: {
        min: 2,
        max: 4,
        itemSlots: { required: ["score", "label"], optional: ["tone"] },
      },
    },
    html: () =>
      `<article class="crd crd-v11 crd-37 crd--audit-sheet" data-template-id="crd-37-audit-sheet" data-section="card" data-accent="sage" data-info-format="audit_sheet">${container(
        "crd-audit-root",
        [
          container(
            "crd-audit-header",
            [
              text("div", "crd-audit-badge", "headerBadge"),
              container("", [text("div", "crd-audit-title", "headerTitle"), text("p", "crd-audit-subtitle", "headerSubtitle")].join("")),
            ].join("")
          ),
          container(
            "crd-audit-segment",
            [
              `<div class="crd-audit-segment-title">Warning Signs:</div>`,
              container(
                "crd-audit-warn-grid",
                [
                  container(
                    "crd-audit-warn-stack",
                    `{{#warningsLeft}}${container("crd-audit-warn-item", [`<span class="crd-audit-warn-icon" aria-hidden="true">!</span>`, text("span", "", "body")].join(""), ` data-item-index="{{@index0}}"`)}}{{/warningsLeft}}`
                  ),
                  `<div class="crd-audit-wire" aria-hidden="true"></div>`,
                  container(
                    "crd-audit-warn-stack",
                    `{{#warningsRight}}${container("crd-audit-warn-item", [`<span class="crd-audit-warn-icon" aria-hidden="true">!</span>`, text("span", "", "body")].join(""), ` data-item-index="{{@index0}}"`)}}{{/warningsRight}}`
                  ),
                ].join("")
              ),
            ].join("")
          ),
          container(
            "crd-audit-segment",
            [
              `<div class="crd-audit-segment-title crd-audit-segment-title--check">Current State Checklist:</div>`,
              container(
                "crd-audit-checks",
                `{{#checks}}${container("crd-audit-check-row", [`<span class="crd-audit-check-icon" aria-hidden="true">✓</span>`, text("span", "", "body")].join(""), ` data-item-index="{{@index0}}"`)}}{{/checks}}`
              ),
            ].join("")
          ),
          container(
            "crd-audit-score-grid",
            [
              container(
                "crd-audit-score-matrix",
                [
                  `<div class="crd-audit-score-header">Quick Score:</div>`,
                  container(
                    "crd-audit-score-bands",
                    `{{#scoreBands}}${container("crd-audit-score-col", [text("span", "crd-audit-score-pill", "score"), text("span", "crd-audit-score-label", "label")].join(""), ` data-tone="{{tone}}" data-item-index="{{@index0}}"`)}}{{/scoreBands}}`
                  ),
                ].join("")
              ),
              container(
                "crd-audit-score-output",
                [
                  text("span", "crd-audit-output-label", "scoreOutputLabel"),
                  text("div", "crd-audit-output-value", "scoreValue"),
                  `<div class="crd-audit-output-line" aria-hidden="true"></div>`,
                ].join("")
              ),
            ].join("")
          ),
        ].join("")
      )}</article>`,
  },
];

const SAMPLE_CONTENT = {
  "crd-01-stat-list": {
    headerTitle: "State / Statistics Card",
    item1Number: "1",
    item1Title: "Metric Down",
    item1Body: "Median impressions are down 68% from peak.",
    item2Number: "2",
    item2Title: "Growth Gap",
    item2Body: "Top creators outperform the average creator.",
    item3Number: "3",
    item3Title: "Competition",
    item3Body: "More content means less reach per post.",
  },
  "crd-02-rules-list": {
    headerTitle: "Rules Card",
    item1Number: "1",
    item1Title: "Long Form Wins",
    item1Body: "Detailed content performs better.",
    item2Number: "2",
    item2Title: "External Links OK",
    item2Body: "Quality matters more than links.",
  },
  "crd-03-ranking-table": {
    headerTitle: "Ranking Table Card",
    col1Header: "Format",
    col2Header: "Share",
    row1Label: "Infographics",
    row1Value: "29%",
    row2Label: "Video",
    row2Value: "26%",
    row3Label: "Quotes",
    row3Value: "24%",
  },
  "crd-04-lottery-list": {
    headerTitle: "Lottery List Card",
    item1Number: "1",
    item1Text: "Career Development — 1.2%",
    item2Number: "2",
    item2Text: "Work-Life Balance — 0.5%",
    item3Number: "3",
    item3Text: "Leadership — 0.3%",
  },
  "crd-05-formula-grid": {
    headerTitle: "Formula Grid Card",
    cell1: "Build something valuable",
    cell2: "Solve a real problem",
    cell3: "Explain the value",
    cell4: "Ask for action",
    formula: "A + B = Leads",
  },
  "crd-06-feature-row": {
    headerTitle: "Comment Multipliers",
    feature1: "Reply Quickly",
    feature2: "Executive Comments",
    feature3: "ICP Engagement",
  },
  "crd-07-process-steps": {
    headerTitle: "Process Steps Card",
    step1Number: "1",
    step1Text: "Find a winner",
    step2Number: "2",
    step2Text: "Adapt to niche",
    step3Number: "3",
    step3Text: "Lead with value",
    step4Number: "4",
    step4Text: "Choose format",
  },
  "crd-08-comment-multipliers": {
    headerTitle: "Comment Multipliers",
    feature1Icon: "",
    feature1Body: "Reply to comments! Top 1% creators reply 255% more than the average.",
    feature2Icon: "",
    feature2Body: "Comments from execs amplify reach most.",
    feature3Icon: "",
    feature3Body: "Engagement from accounts your ICP follows pulls you into their feeds.",
  },
  "crd-09-outlier-post": {
    headerTitle: "How To Make An Outlier Post",
    step1Number: "1",
    step1Title: "Find a winner.",
    step1Body: "Find viral posts in Saywhat or your feed.",
    step2Number: "2",
    step2Title: "Adapt to your niche.",
    step2Body: "Hook, Visual, or Topic. Don't copy.",
    step3Number: "3",
    step3Title: "Lead with education.",
    step3Body: "It's the #1 outlier driver.",
    step4Number: "4",
    step4Title: "Pick a viral format.",
    step4Body: "Infographics, video, and carousels win.",
  },
  "crd-10-state-linkedin": {
    headerTitle: "The State Of LinkedIn™ As Of Q1 2026",
    item1GutterIcon: "📈",
    item1Number: "1",
    item1Lead: "Median impressions are down",
    item1Body: " 68% from the 2023 peak. Down another 2% from Q4 2025.",
    item2GutterIcon: "💬",
    item2Number: "2",
    item2Lead: "The growth gap is brutal.",
    item2Body: " Median creator gets 4 followers/week. Top 1% gets 978/week.",
    item3GutterIcon: "🔗",
    item3Number: "3",
    item3Lead: "3 forces eating reach:",
    item3Body: " more creators, more ads, and boosted posts.",
    item4GutterIcon: "👥",
    item4Number: "4",
    item4Lead: "Follower count matters less than ever.",
    item4Body: " Some 10-25k follower accounts are growing fast as 100k+ accounts.",
    item5GutterIcon: "✓",
    item5Number: "5",
    item5Lead: "LinkedIn confirmed the new algorithm",
    item5Body: " in March 2026. Niche content is finding its audience.",
  },
  "crd-11-timeline-workflow": {
    nodes: [
      {
        icon: "👤",
        title: "Profile picture:",
        body: "Use a clear headshot, neutral background, and no selfies. 400×400 px",
      },
      {
        icon: "📋",
        title: "Headline:",
        body: "[Who you help] + [how you help them] + [proof]",
      },
      {
        icon: "⏱",
        title: "5 second test:",
        body: "Can new profile visitors understand what you do in under 5 seconds?",
      },
      {
        icon: "📖",
        title: "Problem bank:",
        body: "List 20–30 pains, objections, and questions your ideal customer already has.",
      },
      {
        icon: "✎",
        title: "One writing structure:",
        body: "Proof-Problem-Agitate-Solution is my favorite still.",
      },
      {
        icon: "🎨",
        title: "Visuals:",
        body: "Use Saywhat to create them. They're a part of your hook.",
      },
    ],
  },
  "crd-12-app-integration-list": {
    apps: [
      {
        icon: "📁",
        number: "1",
        name: "Google Drive",
        badge: "Docs",
        body: "Claude searches and reads your Docs, Sheets and Slides mid-chat without you uploading anything.",
      },
      {
        icon: "📅",
        number: "3",
        name: "Google Calendar",
        badge: "Ops",
        body: "Claude schedules meetings, manages invites and RSVPs based on your availability.",
      },
      {
        icon: "📝",
        number: "5",
        name: "Notion",
        badge: "Docs",
        body: "Claude connects to your workspace to search pages, update databases and pull briefs mid-chat.",
      },
    ],
  },
  "crd-13-ai-citation-rules": {
    headerTitle: "The Five Rules Of AI Citation",
    rules: [
      {
        number: "1",
        title: "Prioritise third-party validation",
        body: "AI trusts what others say about you more than what you say about yourself.",
      },
      {
        number: "2",
        title: "Be specific, not broad",
        body: "Precise answers to precise questions get cited. General overviews get skipped.",
      },
      {
        number: "3",
        title: "Structure for machines",
        body: "AI extracts from well-organised content. Dense prose gets ignored.",
      },
      {
        number: "4",
        title: "Stay current",
        body: "76.4% of ChatGPT's top-cited pages were updated in the last 30 days.",
      },
      {
        number: "5",
        title: "Track your citations",
        body: "You can't improve what you don't measure. Monitor where your brand appears monthly.",
      },
    ],
  },
  "crd-14-significance-list": {
    headerTitle: "WHY IT'S SIGNIFICANT",
    introText:
      "Anthropic is building an AI-native version of the entire knowledge work stack. Code, Cowork, and now Design.",
    items: [
      {
        icon: "💻",
        title: "Code is the universal medium.",
        body: "Every video, deck, website, and app is now just code under the hood. Once code is cheap, everything built from it is cheap.",
      },
      {
        icon: "🔧",
        title: "The design team just got smaller.",
        body: "You don't need a designer, a slide deck person, and a web developer. One tool does 80% of the work.",
      },
      {
        icon: "⚡",
        title: "Speed is the new moat.",
        body: "Founders who ship product and marketing in a day will outrun founders who wait 3 weeks for an agency.",
      },
      {
        icon: "🖥",
        title: "Every knowledge worker is a designer now.",
        body: "If you can write a prompt, you can build the asset. The bottleneck has moved from skill to taste.",
      },
    ],
  },
  "crd-15-perspective-split": {
    labelText: "Think of it this way:",
    items: [
      {
        tone: "orange",
        body: "Figma = the paintbrush you have to learn before you can paint",
      },
      {
        tone: "green",
        body: "Design = the skilled designer who hands you finished work",
      },
    ],
  },
  "crd-16-before-after-workflow": {
    beforeTitle: "Without Skills",
    beforeBadge: "✕",
    beforeBody:
      "You spend weeks briefing designers, waiting for 3 directions back, and still need another round of edits before anything's usable.",
    afterTitle: "With Skills",
    afterBadge: "✓",
    afterBody:
      "You describe the idea, answer a few questions, get 3 wireframe directions in 4 minutes, and push the winner to hi-fi in the same session.",
  },
  "crd-17-ship-grid": {
    headerTitle: "WORK YOU CAN ACTUALLY SHIP WITH DESIGN",
    introText: "Outputs founders can produce right now.",
    items: [
      {
        icon: "📊",
        body: "Investor pitch deck in under an hour. Paste rough notes, get a full VC-style deck with speaker notes and unit economics.",
      },
      {
        icon: "🌐",
        body: "Landing page for a new product or offer. Hero, features, testimonials, pricing, FAQ — first draft in 5 minutes.",
      },
      {
        icon: "📱",
        body: "Mobile app MVP before hiring a dev. Validate the idea with working screens and get feedback fast.",
      },
      {
        icon: "📋",
        body: "Internal dashboards and tools. Reporting dashboards, admin panels, team wikis.",
      },
      {
        icon: "🎨",
        span: "full",
        body: "Content and social assets. Infographics, carousels, newsletter templates, one-pagers.",
      },
    ],
  },
  "crd-18-brand-setup-list": {
    headerTitle: "SET IT UP WITH YOUR BRAND GUIDELINES",
    introText:
      "Design without context gives you generic output. Ground it in your brand before the first prompt.",
    items: [
      {
        icon: "📤",
        number: "1",
        title: "Upload your Figma file or UI kit.",
        body: "Drag the file straight in. Design will pull colours, type, and components to ground every output.",
      },
      {
        icon: "🖼",
        number: "2",
        title: "Drop in screenshots of your current site.",
        body: "If you don't have a Figma, 3-4 screenshots of your homepage and product pages give it enough to match your look.",
      },
      {
        icon: "🔗",
        number: "3",
        title: "Paste a reference site or competitor.",
        body: '"Make this feel like stripe.com but warmer" works better than describing the aesthetic in words.',
      },
      {
        icon: "📦",
        number: "4",
        title: "Build a Design System project once.",
        body: "Feed it your brand, let it generate tokens for colour, type, spacing, radius. Reuse across every project.",
      },
      {
        icon: "🎤",
        number: "5",
        title: "Add your brand voice rules.",
        body: "Forbidden words, tone guidelines, spelling preferences. Copy is as much of the design as the visuals.",
      },
    ],
  },
  "crd-19-ranked-columns": {
    headerTitle: "THE 6 USE CASES, RANKED BY HOW GOOD DESIGN IS",
    introText:
      "I've tested every feature. Here's the honest ranking, because not all of them are ready yet.",
    columns: [
      {
        number: "1",
        title: "Wireframes & Prototypes",
        body: "Best in class. 3 distinct directions in 4 minutes, push the winner to hi-fi. This is the killer use case.",
        stars: "★★★★★",
        score: "10/10",
      },
      {
        number: "2",
        title: "Pitch Decks & Slides",
        body: "Unreal. Hand it a rough idea, get a fully structured Sequoia-style deck back with speaker notes.",
        stars: "★★★★★",
        score: "9/10",
      },
      {
        number: "3",
        title: "Landing Pages & Marketing Sites",
        body: "Excellent for v1 landing pages and conversion-focused layouts. Design hits 80-90% first try.",
        stars: "★★★★☆",
        score: "8/10",
      },
      {
        number: "4",
        title: "Mobile App Designs",
        body: "Genuinely good — a clear MVP in 4 minutes. Worth using before you hire a designer.",
        stars: "★★★★☆",
        score: "7/10",
      },
      {
        number: "5",
        title: "Design Systems",
        body: "Useful if you upload a Figma kit to ground it. Worth doing once and reusing forever.",
        stars: "★★★☆☆",
        score: "6/10",
      },
      {
        number: "6",
        title: "Animated Videos",
        body: "Not there yet. Use a dedicated AI video tool instead.",
        stars: "★★☆☆☆",
        score: "4/10",
      },
    ],
  },
  "crd-20-dept-module": {
    badgeText: "Dept 01 · Quick Thinking",
    title: "Chat",
    description:
      "The classic, you type and it responds. The entry point to the whole stack and the one you'll use most.",
    useWhenLabel: "Use When:",
    useWhenText: "you need an answer, a rewrite, or a quick sanity check",
    reportsDividerLabel: "DIRECT REPORTS:",
    reports: [
      {
        icon: "📄",
        title: "Projects",
        body: "persistent folders that remember your files",
      },
      {
        icon: "📦",
        title: "Artifacts",
        body: "interactive outputs like charts and calculators inside chat",
      },
      {
        icon: "⚙",
        title: "Styles",
        body: "lock in your tone of voice without re-briefing every time",
      },
    ],
  },
  "crd-21-profile-spotlight": {
    headerIcon: "📺",
    headerTitle: "How To Turn Your LinkedIn Profile Into A Landing Page",
    bodyText:
      "The complete guide to turning your profile into an effective 60-second pitch.",
  },
  "crd-22-inside-split": {
    headerTitle: "HERE'S WHAT YOU'LL FIND INSIDE:",
    heroIcon: "📋",
    heroNumber: "01",
    heroTitle: "Content Audit",
    items: [
      { label: "Quick-Wins Across 2 Categories" },
      { label: "Content Structure" },
      { label: "Content Uniqueness & Authority" },
    ],
  },
  "crd-23-usecase-list": {
    headerBadge: "4",
    headerTitle: "Best Use Cases",
    items: [
      {
        number: "1",
        title: "Pitch decks and presentations",
        body: "Hand it a rough outline. Get a complete, on-brand deck in minutes.",
        tone: "coral",
      },
      {
        number: "2",
        title: "Marketing visuals",
        body: "Build landing pages, social assets, and campaign visuals yourself.",
        tone: "orange",
      },
      {
        number: "3",
        title: "Realistic prototypes",
        body: "Turn a static mockup into a shareable, interactive prototype.",
        tone: "olive",
      },
      {
        number: "4",
        title: "Product features",
        body: "Sketch a feature flow in one conversation.",
        tone: "teal",
      },
      {
        number: "5",
        title: "Design options",
        body: "Test multiple directions in the time it used to take to build one.",
        tone: "red",
      },
    ],
  },
  "crd-24-pricing-spotlight": {
    headerTitle: "Free",
    bodyText:
      "Try before you commit, limited messages, enough to test but not enough to rely on",
  },
  "crd-25-capability-matrix": {
    rows: [
      {
        usecase: "Strategic decision, legal review, pitch deck",
        model: "Opus 4.7",
        verdict: "Stakes are high and 10 extra seconds of thinking is worth it",
      },
      {
        usecase: "Everyday writing, code, research, customer emails",
        model: "Sonnet 4.6",
        verdict: "Your daily driver, default here unless you have a reason not to",
      },
      {
        usecase: "Classification, tagging, high-volume automations",
        model: "Haiku 4.5",
        verdict: "You're running the task thousands of times so speed and cost matter most",
      },
    ],
  },
  "crd-26-learning-directory": {
    entries: [
      {
        number: "1",
        title: "Claude 101",
        body: "Learn how to use Claude for everyday work tasks.",
        linkUrl: "https://anthropic.skilljar.com/claude-101",
        icon: "💻",
        tone: "1",
      },
      {
        number: "2",
        title: "Introduction To Claude Cowork",
        body: "Learn to work alongside Claude on your real files and projects.",
        linkUrl: "https://anthropic.skilljar.com/introduction-to-claude-cowork",
        icon: "👥",
        tone: "2",
      },
      {
        number: "3",
        title: "The Complete Guide To Building Claude Skills",
        body: "Learn how to create Skills for specific tasks or workflows.",
        linkUrl: "https://resources.anthropic.com/hubfs/The-Complete-Guide-to-Building-Skill-for-Claude.pdf",
        icon: "📄",
        tone: "3",
      },
      {
        number: "4",
        title: "Getting Started With Perplexity",
        body: "Get started with Perplexity for AI-powered fast and trustworthy research.",
        linkUrl: "https://www.perplexity.ai/hub/getting-started",
        icon: "📁",
        tone: "4",
      },
    ],
  },
  "crd-27-status-panel": {
    headerBadge: "1",
    headerTitle: "Photos = Status",
    items: [
      {
        badge: "✕",
        body: "Excessive selfies signal low status.",
        tone: "negative",
      },
      {
        badge: "✓",
        body: "Authority pics (e.g. on stage) and throwback pics build credibility.",
        tone: "positive",
      },
    ],
  },
  "crd-28-citation-blueprint": {
    headerTitle: "GET CITED EVERYWHERE",
    timeBadge: "15 MIN",
    introText: "Citations are the new backlinks",
    toolsSectionTitle: "TOOLS:",
    footerText:
      "Searchable tracks every citation you earn so you know what's landing, but the relationships and replies are yours.",
    steps: [
      {
        duration: "5 min",
        body: "Find 2 active threads on Reddit or Quora where buyers are asking your category question, reply with genuine value, brand mention secondary",
      },
      {
        duration: "5 min",
        body: "Update your G2, Capterra or relevant review platform listing, AI pulls heavily from review sites for recommendations",
      },
      {
        duration: "5 min",
        body: "Repost or repurpose one of your own pieces as a LinkedIn post or YouTube comment, AI scans your full digital footprint, not just your website",
      },
    ],
    tools: [
      { iconText: "r/", label: "Reddit", tone: "reddit" },
      { iconText: "Q", label: "Quora", tone: "quora" },
      { iconText: "G₂", label: "G2 / Capterra", tone: "g2" },
      { iconText: "in", label: "LinkedIn", tone: "linkedin" },
    ],
  },
  "crd-29-biz-model-split": {
    headerTitle: "Choose A Business Model",
    panels: [
      {
        title: "1. Digital Products",
        row1Label: "What:",
        row1Body: "Ebooks, templates, checklists, or video courses.",
        row2Label: "Pros:",
        row2Body: "100% profit margins, infinite scale, build it once and sell forever.",
        row3Label: "Cons:",
        row3Body: "Requires traffic and high trust to convert cold audiences.",
      },
      {
        title: "2. High-Ticket Services",
        row1Label: "What:",
        row1Body: "Consulting, coaching, or freelance execution.",
        row2Label: "Pros:",
        row2Body: "Need very few clients to hit income goals, fast feedback loops.",
        row3Label: "Cons:",
        row3Body: "Trading time for money, difficult to scale without a team.",
      },
    ],
  },
  "crd-30-roadmap-timeline": {
    headerTitle: "The Road To $10k/Month",
    nodes: [
      {
        stepLabel: "STEP 01",
        stageBadge: "FOUNDATION",
        title: "Choose Niche",
        body: "Pick one specific industry problem you can realistically solve over the next 6 months.",
      },
      {
        stepLabel: "STEP 02",
        stageBadge: "OFFER",
        title: "Build Asset",
        body: "Create a minimum viable version of your resource, landing page, or service package.",
      },
      {
        stepLabel: "STEP 03",
        stageBadge: "LAUNCH",
        title: "Get 3 Clients",
        body: "Work with your first clients manually to dial in your delivery tracking and case studies.",
      },
      {
        stepLabel: "STEP 04",
        stageBadge: "SCALE",
        title: "Automate System",
        body: "Build out operational software flows, outsourcing patterns, and product ecosystems.",
      },
    ],
  },
  "crd-31-model-selection": {
    headerBadge: "1",
    headerTitle: "MODEL SELECTION",
    description: "Switch to Opus 4.7 for complex tasks, Sonnet 4.6 for everyday work.",
    headerIcon: "🧠",
    replaceLabel: "Replaces:",
    replaceBody: "Outputs that lose your logic halfway through.",
  },
  "crd-32-funnel-pyramid": {
    layers: [
      {
        number: "1",
        title: "Presence Layer",
        subtitle: "Where your customers are looking",
        tone: "1",
        check1: "Google Search and Bing",
        check2: "ChatGPT, Perplexity, Gemini, and Claude",
        check3: "Google AI Overviews and AI Mode",
        check4: "LinkedIn, Reddit, and industry forums",
        check5: "YouTube and video search",
        check6: "Voice assistants and agentic AI tools",
      },
      {
        number: "2",
        title: "Citation Layer",
        subtitle: "How AI surfaces your brand",
        tone: "2",
        check1: "Named in AI-generated answers",
        check2: "URL cited as a source in Perplexity and ChatGPT",
        check3: "Included in Google AI Overviews",
        check4: "Recommended in comparison and buying queries",
        check5: "Mentioned in community discussions AI platforms index",
        check6: "Featured in knowledge panels and entity results",
      },
      {
        number: "3",
        title: "Content Layer",
        subtitle: "What earns the citation",
        tone: "3",
        check1: "Answer-first structure. Point the key point in the first sentence",
        check2: "Original data, research, and firsthand experience",
        check3: "Named statistics with cited, verifiable sources",
        check4: "One clear topic and intent per page",
        check5: "Regularly refresh. Content under 90 days old is cited 3x more",
        check5Span: "full",
      },
    ],
  },
  "crd-33-io-matrix": {
    inputsTitle: "The Inputs / What You Feed It",
    outputsTitle: "The Outputs / What You Get Back",
    inputs: [
      {
        number: "1",
        title: "Build Your Voice Project",
        body: "Open Claude, create a Project, name it after yourself. This becomes your home base for everything you do.",
        icon: "🎤",
      },
      {
        number: "2",
        title: "Upload Everything You've Written",
        body: "Newsletters, posts, transcripts, decks, anything that sounds like you. Drop it all in.",
        icon: "📤",
      },
      {
        number: "3",
        title: "Write A Tone Doc In Markdown",
        body: "One file with your voice rules, banned phrases, sentence patterns, who you write for.",
        icon: "✎",
      },
    ],
    outputs: [
      {
        title: "A Second Brain You Own",
        body: "Everything in one place, no more digging through old Google Docs or Slack threads.",
      },
      {
        title: "Output That Sounds Like You",
        body: "Your phrases, your rhythm, your opinions, your edge, all baked into every response.",
      },
      {
        title: "No More Brief Writing",
        body: "The voice doc does the briefing for you, so you can skip the setup and get to work.",
      },
    ],
  },
  "crd-34-seo-comparison": {
    columns: [
      {
        acronym: "SEO",
        subtitle: "Search Engine Optimisation",
        tone: "seo",
        searchQuery: "Best Consulting Firm UK",
        previewText:
          "McKinsey | Brilliant Moves — Brilliant Thinking Starts Here. Shape Your Brilliant Move With McKinsey Strategy.",
        formula: "SEO = Getting your business's website to appear in search results",
        howItWorks1: "Identify high-intent keywords and map them to service pages.",
        howItWorks2: "Build authoritative backlinks and optimise on-page content.",
        pros1: "Proven, steady traffic driver.",
        pros2: "Builds long-term authority.",
        cons1: "Slow to show results.",
        cons2: "Vulnerable to algorithm updates.",
      },
      {
        acronym: "AEO",
        subtitle: "Answer Engine Optimisation",
        tone: "aeo",
        searchQuery: "Best Consulting Firm London?",
        previewText:
          "AI Overview: The best firm depends on specialization, dominated by McKinsey & Company and Boston Consulting Group.",
        formula: "AEO = Getting your expertise extracted into answer boxes and AI Overviews",
        howItWorks1: "Provide concise, direct answers to the questions your clients are asking.",
        howItWorks2: "Use FAQ and How-To schema for structured data.",
        pros1: "Instant authority and brand visibility.",
        pros2: "Strong for voice and mobile queries.",
        cons1: "Some users get the answer without clicking through.",
        cons2: "Snippet positions change frequently.",
      },
      {
        acronym: "GEO",
        subtitle: "Generative Engine Optimisation",
        tone: "geo",
        searchQuery: "Which London Consulting Firm?",
        previewText:
          "These Are The Elite Firms: McKinsey & Company, Bain & Company, Boston Consulting Group (BCG)",
        formula: "GEO = Getting cited by name in detailed AI-generated recommendations",
        howItWorks1: "Publish clear, well-structured thought leadership with citations and data.",
        howItWorks2: "Build presence on the credible sources AI models pull from.",
        pros1: "Early-mover advantage in AI search.",
        pros2: "Positions your firm as a trusted authority.",
        cons1: "Hard to measure direct impact.",
        cons2: "Requires multi-platform presence beyond your website.",
      },
    ],
  },
  "crd-35-domain-metrics": {
    rows: [
      { icon: "▶", name: "youtube.com", tone: "yt", barWidth: "86.8", value: "8.68%" },
      { icon: "Me", name: "medium.com", tone: "med", barWidth: "59.3", value: "5.93%" },
      { icon: "f", name: "facebook.com", tone: "fb", barWidth: "54.8", value: "5.48%" },
      { icon: "◆", name: "mapbox.com", tone: "mb", barWidth: "48.2", value: "4.82%" },
    ],
  },
  "crd-36-dual-track": {
    globalBadge: "Now focused exclusively on two tracks.",
    tracks: [
      {
        title: "Brand Track",
        tone: "brand",
        description: "Get your business recommended by AI.",
        triggerTitle: "You should join if:",
        item1: "You sell physical products online (DTC, Shopify, Amazon, etc)",
        item2: "You want your products recommended when people ask AI for shopping advice",
        item3: "You're a Head of E-commerce, CMO, or Growth Lead at a product brand",
        footerMetric: "250% avg. increase in AI product citations within 90 days.",
      },
      {
        title: "Agency Track",
        tone: "agency",
        description: "Build AI search as a premium service.",
        triggerTitle: "You should join if:",
        item1: "You're a digital marketing, SEO, or full-service agency",
        item2: "Your clients are asking about AI search and you need answers",
        item3: "You want to build AI search as a premium service offering",
        footerMetric: "$47K avg. new annual revenue added within 90 days.",
      },
    ],
  },
  "crd-37-audit-sheet": {
    headerBadge: "1",
    headerTitle: "Technical Foundation",
    headerSubtitle: "Can AI find and read your site?",
    scoreOutputLabel: "SCORE",
    scoreValue: "",
    warningsLeft: [
      { body: "AI crawlers blocked in robots.txt" },
      { body: "Pages built in browser, not server-side" },
    ],
    warningsRight: [
      { body: "No schema markup on key pages" },
      { body: "No llms.txt file in root directory" },
    ],
    checks: [
      { body: "GPTBot, PerplexityBot, ClaudeBot allowed" },
      { body: "Article and FAQ schema on key pages" },
      { body: "Server-side rendering confirmed" },
      { body: "H1, H2, H3 hierarchy logical throughout" },
      { body: "llms.txt created and submitted" },
    ],
    scoreBands: [
      { score: "5/5", label: "Fully retrievable", tone: "emerald" },
      { score: "3-4/5", label: "Partially accessible", tone: "green" },
      { score: "1-2/5", label: "Significant gaps", tone: "yellow" },
      { score: "0/5", label: "Invisible to AI", tone: "dark" },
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
  sourceRef:
    template.sourceRef ?? `cards_templates1.html#type-${template.sourceType}`,
  slots: {
    required: template.requiredSlots,
    optional: template.optionalSlots,
  },
  ...(template.repeatable ? { repeatable: template.repeatable } : {}),
  layout: {
    accent: template.accent,
    infoFormat: template.infoFormat,
  },
  supportsPresets: PRESETS,
  tags: template.tags,
  files: {
    html: "template.html",
    css: "template.css",
  },
});

const createTemplateCss = (template) => {
  const groupNum = Number(template.group);
  const maxWidth =
    groupNum === 20
      ? "420px"
      : groupNum === 21
        ? "400px"
        : groupNum === 22
          ? "840px"
          : groupNum === 23
            ? "620px"
            : groupNum === 24
              ? "320px"
              : groupNum === 25
                ? "900px"
                : groupNum === 26
                  ? "820px"
                  : groupNum === 27
                    ? "440px"
                    : groupNum === 28
                      ? "480px"
                      : groupNum === 29
                        ? "820px"
                        : groupNum === 30
                          ? "840px"
                          : groupNum === 31
                            ? "440px"
                            : groupNum === 32
                              ? "820px"
                              : groupNum === 33
                                ? "900px"
                                : groupNum === 34
                                  ? "960px"
                                  : groupNum >= 35
                                    ? "900px"
                                    : groupNum >= 19
                  ? "960px"
                  : groupNum >= 17
                    ? "860px"
                    : groupNum >= 14
                      ? "820px"
                      : groupNum >= 11
                        ? "900px"
                        : groupNum >= 8
                          ? "800px"
                          : "520px";
  return `/* Card template: ${template.id} */
.crd.${getRootClass(template.id)} {
  max-width: min(100%, ${maxWidth});
}
`;
};

function writeTemplate(template) {
  const dir = path.join(OUTPUT, template.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(createManifest(template), null, 2) + "\n");
  fs.writeFileSync(path.join(dir, "template.html"), template.html().replace(/>\s+</g, "><").trim() + "\n");
  fs.writeFileSync(path.join(dir, "template.css"), createTemplateCss(template));
}

const catalog = {
  schemaVersion: 1,
  section: "card",
  source: "cards_templates1.html,card_template2.html,card_template3.html,card_template4.html,card_template5.html,card_template6.html,card_template7.html,card_template8.html,card_template9.html,card_template10.html,card_template11.html",
  templates: CARD_TEMPLATES.map((t) => ({
    id: t.id,
    group: t.group,
    name: t.name,
    description: t.description,
    tags: t.tags,
    requiredSlots: t.requiredSlots,
    optionalSlots: t.optionalSlots,
    ...(t.repeatable ? { repeatable: t.repeatable } : {}),
    accent: t.accent,
    infoFormat: t.infoFormat,
    sourceType: t.sourceType,
    status: "active",
  })),
};

fs.mkdirSync(OUTPUT, { recursive: true });
fs.mkdirSync(path.dirname(SAMPLE_SLOTS_PATH), { recursive: true });

for (const template of CARD_TEMPLATES) {
  writeTemplate(template);
}

fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2) + "\n");
fs.writeFileSync(SAMPLE_SLOTS_PATH, JSON.stringify(SAMPLE_CONTENT, null, 2) + "\n");

console.log(`Generated ${CARD_TEMPLATES.length} card templates in ${OUTPUT}`);
