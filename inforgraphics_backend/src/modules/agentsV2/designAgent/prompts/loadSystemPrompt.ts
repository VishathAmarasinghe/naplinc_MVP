import fs from "fs";
import path from "path";
import type { DesignHandoff } from "../services/buildDesignHandoff";

let cachedDesignPrompt: string | null = null;

function resolveDesignPromptPath(): string {
  return path.join(__dirname, "designCreator.system.md");
}

export function loadDesignCreatorPrompt(): string {
  if (cachedDesignPrompt) return cachedDesignPrompt;
  cachedDesignPrompt = fs
    .readFileSync(resolveDesignPromptPath(), "utf8")
    .trim();
  return cachedDesignPrompt;
}

export function buildDesignCreatorSystemPrompt(handoff: DesignHandoff): string {
  const base = loadDesignCreatorPrompt();

  return [
    base,
    "",
    "---",
    "",
    "# PROJECT SUMMARY",
    "",
    handoff.projectSummary,
    "",
    "# CANVAS",
    "",
    JSON.stringify(handoff.canvas, null, 2),
    "",
    "# USER BRIEF",
    "",
    JSON.stringify(handoff.brief, null, 2),
    "",
    "# GATHERED CONTEXT",
    "",
    JSON.stringify(handoff.gatheredContext, null, 2),
    "",
    "# AGREEMENT SECTIONS (content + layout from Agent 1)",
    "",
    JSON.stringify(handoff.agreementSections, null, 2),
    "",
    "# WIREFRAME REFERENCE (spatial allocation only — NOT a component specification)",
    "",
    "The wireframe below shows how Agent 1 divided the canvas into spatial zones.",
    "It tells you WHAT CONTENT lives WHERE and in WHAT PROPORTION.",
    "It does NOT tell you how to design those zones. That is entirely your creative decision.",
    "Do not replicate the grey wireframe boxes. Transform each spatial region into a rich visual composition.",
    "",
    JSON.stringify(
      {
        title: handoff.wireframeDocument.title,
        sectionCount: handoff.wireframeDocument.sections.length,
        htmlPreview: handoff.wireframeDocument.html.slice(0, 3000),
      },
      null,
      2
    ),
    "",
    "# LOCKED DESIGN BLUEPRINT",
    "",
    JSON.stringify(handoff.blueprint, null, 2),
    "",
    "# SEMANTIC LAYOUT SPEC",
    "",
    JSON.stringify(handoff.semanticSpec, null, 2),
    "",
    "## CREATIVE MANDATE",
    "Honor content ownership, narrative order, and spatial allocation from Agent 1.",
    "Do NOT replicate wireframe boxes. Interpret each region creatively and transform it into a visually rich information design composition.",
    "The wireframe is spatial guidance, not component guidance.",
    "Column labels in agreement sections (e.g. 'AI-assisted coding', 'Human-AI collaboration') are content topic names — use them as headings or section identifiers in your design. They are NOT positional identifiers like 'Left' or 'Right'. Never render positional words as visible headings.",
    "Build the canvas as a CSS grid with exactly 4 rows using percentage heights: grid-template-rows: 18% 34% 34% 14% (hero, body-1, body-2, footer — always sums to 100%). Never add more rows. Group all sections into the 2 body rows using interior 2–3 column subgrids. Every interior column must use height: 100%; display: flex; flex-direction: column; and contain max 3 bullets. Use cqw units for all font sizes (hero title: 5–7cqw, body titles: 2.5–3cqw, bullet text: 1.8–2.2cqw, footer: 1.6–2cqw). Never use px for font sizes, padding, or gaps.",
    "Deliver the complete HTML inside `<answer>` only.",
  ].join("\n");
}

export function buildDesignCreatorUserMessage(handoff: DesignHandoff): string {
  const { widthPx, heightPx } = handoff.canvas;
  const heroH   = Math.round(heightPx * 0.18);
  const bodyH   = Math.round(heightPx * 0.34);
  const footerH = Math.round(heightPx * 0.14);
  const colW2   = Math.round(widthPx / 2);
  const colW3   = Math.round(widthPx / 3);
  const sectionCount = handoff.agreementSections.length;

  return [
    `Design the infographic: "${handoff.blueprint.title}"`,
    `Canvas: ${widthPx}×${heightPx}px (${handoff.canvas.preset})`,
    "",
    "CANVAS GRID — FIXED STRUCTURE (mandatory, do not deviate):",
    "Always exactly 4 rows using percentage heights:",
    "  grid-template-rows: 18% 34% 34% 14%;",
    "  grid-template-areas: \"hero\" \"body-1\" \"body-2\" \"footer\";",
    "  grid-template-columns: 1fr;",
    "Never add a 5th row. Never use px or fr for row heights. Percentages always sum to 100%.",
    "",
    `CANVAS BUDGET (approximate pixel sizes at ${widthPx}×${heightPx}):`,
    `  Hero zone:     ${heroH}px tall × ${widthPx}px wide   (18% of canvas height)`,
    `  Body row 1:    ${bodyH}px tall × ${widthPx}px wide   (34%)  →  2-col: ${colW2}px each  |  3-col: ${colW3}px each`,
    `  Body row 2:    ${bodyH}px tall × ${widthPx}px wide   (34%)  →  2-col: ${colW2}px each  |  3-col: ${colW3}px each`,
    `  Footer zone:   ${footerH}px tall × ${widthPx}px wide  (14%)`,
    "",
    `SECTION COUNT: Agent 1 provided ${sectionCount} sections. Map all of them into the 2 body rows using interior subgrids.`,
    `  - If ${sectionCount} ≤ 4: use 2 columns per body row (${colW2}px each)`,
    `  - If ${sectionCount} ≤ 6: use 3 columns per body row (${colW3}px each), or mix 2-col and 3-col`,
    `  - If ${sectionCount} > 6: group related sections into shared interior columns`,
    "",
    "INTERIOR SUBGRID PATTERN (use inside each body row):",
    "  .body-1 { grid-area: body-1; display: grid; grid-template-columns: 1fr 1fr; height: 100%; }",
    "  Each interior column: display: flex; flex-direction: column; height: 100%; overflow: hidden;",
    "",
    "TYPOGRAPHY — USE CQW UNITS (mandatory, never px for fonts or spacing):",
    "  container-type: size on .canvas enables cqw — 1cqw = 1% of canvas width.",
    `  At ${widthPx}px canvas width:`,
    `    5cqw ≈ ${Math.round(widthPx * 0.05)}px   — Hero title`,
    `    6cqw ≈ ${Math.round(widthPx * 0.06)}px   — Large hero title`,
    `    3cqw ≈ ${Math.round(widthPx * 0.03)}px   — Body section title`,
    `    2cqw ≈ ${Math.round(widthPx * 0.02)}px   — Body bullet text (minimum readable size)`,
    `    1.6cqw ≈ ${Math.round(widthPx * 0.016)}px — Footer / eyebrow text`,
    "  Font size reference:",
    "    Hero title:         5–7cqw (use bold, condensed weight)",
    "    Hero eyebrow/pill:  1.5–2cqw",
    "    Hero stat values:   2.5–3cqw",
    "    Body section title: 2.5–3cqw",
    "    Body bullet text:   1.8–2.2cqw  (never below 1.8cqw)",
    "    Footer text:        1.6–2cqw",
    "  Use % or cqw for padding and gap as well (e.g. padding: 3% 4%, gap: 2cqw).",
    "",
    "HERO ZONE BEHAVIOR:",
    "  .hero { display: flex; flex-direction: column; justify-content: flex-end; }",
    "  Push content to the bottom of the hero — the title rests on the gradient, like an editorial poster.",
    "  Leave the top portion as the background image/gradient. Do NOT center content vertically.",
    "",
    "CONTENT DENSITY RULES (mandatory):",
    `  - Hero: eyebrow pill + large title (5–7cqw) + max 3 stat pills. No long subtitle. Fills ${heroH}px bottom-anchored.`,
    `  - Each interior body column: icon + section title (2.5–3cqw) + MAX 3 BULLETS (1.8–2.2cqw). Fits in ~${Math.round(bodyH * 0.9)}px.`,
    `  - Footer: 1–2 lines only. Dark background, white text. Fills ${footerH}px.`,
    "  - If a section has more than 3 bullet points, summarize into 3 sharp bullets.",
    "",
    "INTERIOR COLUMN FILLING (mandatory):",
    "  Every interior column must feel full from top to bottom. If 3 bullets don't fill the column height,",
    "  add a visual accent at the bottom: a colored metric chip, a stat highlight, an icon row, or a visual rule.",
    "  Never leave the bottom third of an interior column empty.",
    "",
    "No position: absolute for content panels. No wireframe labels as headings.",
    "If the result would look like a SaaS dashboard or a Notion page, redesign before outputting.",
    "Output the complete HTML inside `<answer>` only.",
  ].join("\n");
}
