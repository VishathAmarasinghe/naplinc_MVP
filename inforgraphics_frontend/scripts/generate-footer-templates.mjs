#!/usr/bin/env node
/**
 * Generate footer section templates (Phase 1 — 30 variants, groups A–E).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, "..");
const OUTPUT = path.join(ROOT, "public", "templates", "footers");
const CATALOG_PATH = path.join(OUTPUT, "catalog.json");
const SAMPLE_SLOTS_PATH = path.join(
  ROOT,
  "lib",
  "templates",
  "footers",
  "generatedSampleSlots.json"
);

const PRESETS = ["linkedin_1_1", "linkedin_4_5"];
const DEFAULT_HEIGHT = { linkedin_1_1: 88, linkedin_4_5: 96 };

const text = (tag, className, slotName, extra = "") =>
  `<${tag} class="${className}" data-slot="${slotName}" data-type="text"${extra}>{{${slotName}}}</${tag}>`;

const container = (className, content) =>
  `<div class="${className}" data-type="container">${content}</div>`;

const getRootClass = (id) => {
  const parts = id.split("-");
  if (parts.length >= 3) return `${parts[0]}-${parts[1]}-${parts[2]}`;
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

  return `/* Generated footer template styles for ${template.id} */
.ftr.${rootClass} {
  padding-block: var(--ftr-padding-block);
  max-width: min(960px, 100%);
  margin-inline: auto;
}

.ftr.${rootClass} [data-type="container"] {
  width: 100%;
}

.ftr.${rootClass} .ftr-stack,
.ftr.${rootClass} .ftr-split-row,
.ftr.${rootClass} .ftr-triple-row {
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

const GROUP_DEFAULTS = {
  A: { closureIntent: "takeaway", visualWeight: "low" },
  B: { closureIntent: "conversion", visualWeight: "medium" },
  C: { closureIntent: "follow", visualWeight: "medium" },
  D: { closureIntent: "proof", visualWeight: "low" },
  E: { closureIntent: "premium", visualWeight: "high" },
};

const createCatalogEntry = (template) => {
  const defaults = GROUP_DEFAULTS[template.group] ?? GROUP_DEFAULTS.A;
  return {
    id: template.id,
    group: template.group,
    name: template.name,
    description: template.description,
    tags: template.tags,
    requiredSlots: template.requiredSlots,
    optionalSlots: template.optionalSlots,
    closureIntent: template.closureIntent ?? defaults.closureIntent,
    selectionHints: template.selectionHints ?? {
      bestFor: [defaults.closureIntent],
      avoidWhen: defaults.visualWeight === "high" ? ["minimal closure"] : [],
      visualWeight: defaults.visualWeight,
    },
    status: "active",
  };
};

const TEMPLATE_DEFS = [
  // Group A — Simple closure
  {
    id: "ftr-a-01-cta-simple",
    group: "A",
    name: "CTA Simple",
    description: "Centered single call-to-action line.",
    tags: ["cta", "minimal", "centered"],
    requiredSlots: ["cta"],
    optionalSlots: [],
    closureIntent: "conversion",
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-a-01" data-template-id="ftr-a-01-cta-simple" data-section="footer">${container(
        "ftr-stack ftr-stack--center",
        text("p", "ftr-cta", "cta")
      )}</footer>`,
  },
  {
    id: "ftr-a-02-headline-only",
    group: "A",
    name: "Headline Only",
    description: "One-line takeaway closure.",
    tags: ["takeaway", "minimal", "centered"],
    requiredSlots: ["headline"],
    optionalSlots: [],
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-a-02" data-template-id="ftr-a-02-headline-only" data-section="footer">${container(
        "ftr-stack ftr-stack--center",
        text("p", "ftr-headline", "headline")
      )}</footer>`,
  },
  {
    id: "ftr-a-03-headline-subline",
    group: "A",
    name: "Headline + Subline",
    description: "Takeaway with supporting subline.",
    tags: ["takeaway", "subtitle", "centered"],
    requiredSlots: ["headline", "subline"],
    optionalSlots: [],
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-a-03" data-template-id="ftr-a-03-headline-subline" data-section="footer">${container(
        "ftr-stack ftr-stack--center",
        [text("p", "ftr-headline", "headline"), text("p", "ftr-subline", "subline")].join("")
      )}</footer>`,
  },
  {
    id: "ftr-a-04-divider-text",
    group: "A",
    name: "Divider + Text",
    description: "Top rule with centered closure text.",
    tags: ["divider", "takeaway", "centered"],
    requiredSlots: ["headline"],
    optionalSlots: [],
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-a-04" data-template-id="ftr-a-04-divider-text" data-section="footer">${container(
        "ftr-stack ftr-stack--center",
        ['<div class="ftr-divider" aria-hidden="true"></div>', text("p", "ftr-headline", "headline")].join("")
      )}</footer>`,
  },
  // Group B — CTA band
  {
    id: "ftr-b-01-pill-cta",
    group: "B",
    name: "Pill CTA",
    description: "Accent pill button with CTA text.",
    tags: ["cta", "pill", "conversion"],
    requiredSlots: ["cta"],
    optionalSlots: ["ctaUrl"],
    layout: { structure: "inline", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-b-01" data-template-id="ftr-b-01-pill-cta" data-section="footer">${container(
        "ftr-stack ftr-stack--center",
        '<a class="ftr-pill" data-slot="cta" data-type="text" href="{{ctaUrl}}">{{cta}}</a>'
      )}</footer>`,
  },
  {
    id: "ftr-b-02-dark-contrast-band",
    group: "B",
    name: "Dark Contrast Band",
    description: "High-impact dark band with headline, CTA, and subline.",
    tags: ["cta", "dark", "contrast", "closure"],
    requiredSlots: ["headline", "cta"],
    optionalSlots: ["subline"],
    layout: { structure: "stack", alignment: "center" },
    extraCss: `
.ftr.ftr-b-02 .ftr-dark-band {
  width: 100%;
}`,
    html: () =>
      `<footer class="ftr ftr-b-02" data-template-id="ftr-b-02-dark-contrast-band" data-section="footer">${container(
        "ftr-dark-band",
        container(
          "ftr-stack ftr-stack--center",
          [
            text("p", "ftr-headline", "headline"),
            text("p", "ftr-cta", "cta"),
            text("p", "ftr-subline", "subline"),
          ].join("")
        )
      )}</footer>`,
  },
  {
    id: "ftr-b-03-split-hook-cta",
    group: "B",
    name: "Split Hook + CTA",
    description: "Left hook line with pill CTA on the right.",
    tags: ["cta", "split", "hook"],
    requiredSlots: ["hook", "cta"],
    optionalSlots: ["ctaUrl"],
    layout: { structure: "split", alignment: "start" },
    html: () =>
      `<footer class="ftr ftr-b-03" data-template-id="ftr-b-03-split-hook-cta" data-section="footer">${container(
        "ftr-split-row",
        [
          text("p", "ftr-hook", "hook"),
          '<a class="ftr-pill" data-slot="cta" data-type="text" href="{{ctaUrl}}">{{cta}}</a>',
        ].join("")
      )}</footer>`,
  },
  {
    id: "ftr-b-04-highlight-cta",
    group: "B",
    name: "Highlight + CTA",
    description: "Lead text with highlighted phrase and CTA.",
    tags: ["highlight", "cta", "emphasis"],
    requiredSlots: ["lead", "highlight", "cta"],
    optionalSlots: [],
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-b-04" data-template-id="ftr-b-04-highlight-cta" data-section="footer">${container(
        "ftr-stack ftr-stack--center",
        [
          `<p class="ftr-headline" data-type="text"><span data-slot="lead" data-type="text">{{lead}}</span> <span class="ftr-highlight" data-slot="highlight" data-type="text">{{highlight}}</span></p>`,
          text("p", "ftr-cta", "cta"),
        ].join("")
      )}</footer>`,
  },
  // Group C — Creator / follow
  {
    id: "ftr-c-01-follow-author",
    group: "C",
    name: "Follow Author",
    description: "Avatar stack with follow prompt and author name.",
    tags: ["follow", "creator", "linkedin"],
    requiredSlots: ["followPrompt", "authorName"],
    optionalSlots: [],
    layout: { structure: "split", alignment: "end" },
    html: () =>
      `<footer class="ftr ftr-c-01" data-template-id="ftr-c-01-follow-author" data-section="footer">${container(
        "ftr-follow-row",
        [
          '<div class="ftr-avatars" aria-hidden="true"><div class="ftr-avatar"></div><div class="ftr-avatar"></div></div>',
          `<p class="ftr-prompt" data-type="text"><span data-slot="followPrompt" data-type="text">{{followPrompt}}</span> <span class="ftr-author-name" data-slot="authorName" data-type="text">{{authorName}}</span></p>`,
        ].join("")
      )}</footer>`,
  },
  {
    id: "ftr-c-02-handle-bar",
    group: "C",
    name: "Handle Bar",
    description: "Creator handle with short tagline.",
    tags: ["handle", "creator", "brand"],
    requiredSlots: ["handle", "tagline"],
    optionalSlots: [],
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-c-02" data-template-id="ftr-c-02-handle-bar" data-section="footer">${container(
        "ftr-stack ftr-stack--center",
        [text("p", "ftr-handle", "handle"), text("p", "ftr-subline", "tagline")].join("")
      )}</footer>`,
  },
  {
    id: "ftr-c-03-save-share",
    group: "C",
    name: "Save / Share Prompt",
    description: "Engagement prompt for save, repost, or comment.",
    tags: ["engagement", "prompt", "centered"],
    requiredSlots: ["prompt"],
    optionalSlots: [],
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-c-03" data-template-id="ftr-c-03-save-share" data-section="footer">${container(
        "ftr-stack ftr-stack--center",
        text("p", "ftr-prompt", "prompt")
      )}</footer>`,
  },
  {
    id: "ftr-c-04-newsletter-pill",
    group: "C",
    name: "Newsletter Triple Row",
    description: "Hook, link pill, and follow block (sample-design-levels pattern).",
    tags: ["newsletter", "follow", "pill", "triple"],
    requiredSlots: ["hook", "linkLabel", "followPrompt", "authorName"],
    optionalSlots: ["linkUrl"],
    layout: { structure: "grid", alignment: "start" },
    html: () =>
      `<footer class="ftr ftr-c-04" data-template-id="ftr-c-04-newsletter-pill" data-section="footer">${container(
        "ftr-triple-row",
        [
          text("p", "ftr-hook", "hook"),
          '<a class="ftr-pill" data-slot="linkLabel" data-type="text" href="{{linkUrl}}">{{linkLabel}}</a>',
          container(
            "ftr-follow-row",
            [
              '<div class="ftr-avatars" aria-hidden="true"><div class="ftr-avatar"></div><div class="ftr-avatar"></div></div>',
              `<p class="ftr-prompt" data-type="text"><span data-slot="followPrompt" data-type="text">{{followPrompt}}</span> <span class="ftr-author-name" data-slot="authorName" data-type="text">{{authorName}}</span></p>`,
            ].join("")
          ),
        ].join("")
      )}</footer>`,
  },
  {
    id: "ftr-a-05-left-aligned-note",
    group: "A",
    name: "Left Aligned Note",
    description: "Quiet left-aligned footer body text.",
    tags: ["body", "minimal", "left"],
    requiredSlots: ["body"],
    optionalSlots: [],
    layout: { structure: "stack", alignment: "start" },
    html: () =>
      `<footer class="ftr ftr-a-05" data-template-id="ftr-a-05-left-aligned-note" data-section="footer">${container(
        "ftr-stack ftr-stack--start",
        text("p", "ftr-body", "body")
      )}</footer>`,
  },
  {
    id: "ftr-a-06-centered-body-quiet",
    group: "A",
    name: "Centered Body Quiet",
    description: "Centered muted body note for soft closure.",
    tags: ["body", "centered", "quiet"],
    requiredSlots: ["body"],
    optionalSlots: [],
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-a-06" data-template-id="ftr-a-06-centered-body-quiet" data-section="footer">${container(
        "ftr-stack ftr-stack--center",
        ['<div class="ftr-divider" aria-hidden="true"></div>', text("p", "ftr-body", "body")].join("")
      )}</footer>`,
  },
  {
    id: "ftr-b-05-cta-subline-stack",
    group: "B",
    name: "CTA + Subline Stack",
    description: "Primary CTA with supporting subline below.",
    tags: ["cta", "subline", "stack"],
    requiredSlots: ["cta", "subline"],
    optionalSlots: ["ctaUrl"],
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-b-05" data-template-id="ftr-b-05-cta-subline-stack" data-section="footer">${container(
        "ftr-cta-stack",
        [
          '<a class="ftr-pill" data-slot="cta" data-type="text" href="{{ctaUrl}}">{{cta}}</a>',
          text("p", "ftr-subline", "subline"),
        ].join("")
      )}</footer>`,
  },
  {
    id: "ftr-b-06-dual-pill-row",
    group: "B",
    name: "Dual Pill Row",
    description: "Primary and secondary pill CTAs side by side.",
    tags: ["cta", "pill", "dual"],
    requiredSlots: ["cta", "linkLabel"],
    optionalSlots: ["ctaUrl", "linkUrl"],
    layout: { structure: "inline", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-b-06" data-template-id="ftr-b-06-dual-pill-row" data-section="footer">${container(
        "ftr-dual-pill-row",
        [
          '<a class="ftr-pill" data-slot="cta" data-type="text" href="{{ctaUrl}}">{{cta}}</a>',
          '<a class="ftr-secondary-pill" data-slot="linkLabel" data-type="text" href="{{linkUrl}}">{{linkLabel}}</a>',
        ].join("")
      )}</footer>`,
  },
  {
    id: "ftr-c-05-comment-prompt",
    group: "C",
    name: "Comment Prompt",
    description: "Engagement ask focused on comments and discussion.",
    tags: ["engagement", "comment", "prompt"],
    requiredSlots: ["prompt"],
    optionalSlots: [],
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-c-05" data-template-id="ftr-c-05-comment-prompt" data-section="footer">${container(
        "ftr-stack ftr-stack--center",
        text("p", "ftr-prompt", "prompt")
      )}</footer>`,
  },
  {
    id: "ftr-c-06-logo-handle",
    group: "C",
    name: "Logo + Handle",
    description: "Brand mark with creator handle.",
    tags: ["logo", "handle", "brand"],
    requiredSlots: ["logo", "handle"],
    optionalSlots: ["tagline"],
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-c-06" data-template-id="ftr-c-06-logo-handle" data-section="footer">${container(
        "ftr-stack ftr-stack--center",
        [
          container(
            "ftr-brand-row",
            [
              text("span", "ftr-logo-mark", "logo"),
              text("p", "ftr-handle", "handle"),
            ].join("")
          ),
          text("p", "ftr-subline", "tagline"),
        ].join("")
      )}</footer>`,
  },
  // Group D — Proof / metric
  {
    id: "ftr-d-01-single-metric",
    group: "D",
    name: "Single Metric",
    description: "One proof metric with label.",
    tags: ["metric", "proof", "centered"],
    requiredSlots: ["metric", "label"],
    optionalSlots: [],
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-d-01" data-template-id="ftr-d-01-single-metric" data-section="footer">${container(
        "ftr-metric-row",
        [text("p", "ftr-metric", "metric"), text("p", "ftr-label", "label")].join("")
      )}</footer>`,
  },
  {
    id: "ftr-d-02-case-study-line",
    group: "D",
    name: "Case Study Line",
    description: "Proof line with optional supporting metric.",
    tags: ["proof", "case-study"],
    requiredSlots: ["proofLine"],
    optionalSlots: ["metric"],
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-d-02" data-template-id="ftr-d-02-case-study-line" data-section="footer">${container(
        "ftr-stack ftr-stack--center",
        [text("p", "ftr-proof-line", "proofLine"), text("p", "ftr-metric", "metric")].join("")
      )}</footer>`,
  },
  {
    id: "ftr-d-03-source-credit",
    group: "D",
    name: "Source + Credit",
    description: "Attribution with source and credit line.",
    tags: ["source", "credit", "attribution"],
    requiredSlots: ["source", "credit"],
    optionalSlots: [],
    closureIntent: "attribution",
    layout: { structure: "stack", alignment: "start" },
    html: () =>
      `<footer class="ftr ftr-d-03" data-template-id="ftr-d-03-source-credit" data-section="footer">${container(
        "ftr-stack ftr-stack--start",
        ['<div class="ftr-divider" aria-hidden="true"></div>', text("p", "ftr-source", "source"), text("p", "ftr-credit", "credit")].join("")
      )}</footer>`,
  },
  {
    id: "ftr-d-04-proof-metric-cta",
    group: "D",
    name: "Proof Metric + CTA",
    description: "Proof metric with conversion CTA.",
    tags: ["proof", "metric", "cta"],
    requiredSlots: ["proofLine", "metric", "cta"],
    optionalSlots: ["ctaUrl"],
    layout: { structure: "split", alignment: "start" },
    html: () =>
      `<footer class="ftr ftr-d-04" data-template-id="ftr-d-04-proof-metric-cta" data-section="footer">${container(
        "ftr-proof-row",
        [
          container(
            "ftr-metric-row ftr-metric-row--start",
            [text("p", "ftr-proof-line", "proofLine"), text("p", "ftr-metric", "metric")].join("")
          ),
          '<a class="ftr-pill" data-slot="cta" data-type="text" href="{{ctaUrl}}">{{cta}}</a>',
        ].join("")
      )}</footer>`,
  },
  {
    id: "ftr-d-05-disclaimer",
    group: "D",
    name: "Disclaimer",
    description: "Legal or compliance disclaimer text.",
    tags: ["disclaimer", "legal", "quiet"],
    requiredSlots: ["disclaimer"],
    optionalSlots: [],
    closureIntent: "disclaimer",
    layout: { structure: "stack", alignment: "start" },
    html: () =>
      `<footer class="ftr ftr-d-05" data-template-id="ftr-d-05-disclaimer" data-section="footer">${container(
        "ftr-stack ftr-stack--start",
        text("p", "ftr-disclaimer", "disclaimer")
      )}</footer>`,
  },
  {
    id: "ftr-d-06-dual-metric",
    group: "D",
    name: "Dual Metric",
    description: "Two side-by-side proof metrics.",
    tags: ["metric", "dual", "proof"],
    requiredSlots: ["metric", "label", "metric2", "label2"],
    optionalSlots: [],
    layout: { structure: "grid", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-d-06" data-template-id="ftr-d-06-dual-metric" data-section="footer">${container(
        "ftr-dual-metric",
        [
          container(
            "ftr-dual-metric-col",
            [text("p", "ftr-metric", "metric"), text("p", "ftr-label", "label")].join("")
          ),
          container(
            "ftr-dual-metric-col",
            [text("p", "ftr-metric-secondary", "metric2"), text("p", "ftr-label-secondary", "label2")].join("")
          ),
        ].join("")
      )}</footer>`,
  },
  // Group E — Premium / branded
  {
    id: "ftr-e-01-logo-bar",
    group: "E",
    name: "Logo Bar",
    description: "Logo, tagline, and optional CTA in a brand bar.",
    tags: ["logo", "brand", "premium"],
    requiredSlots: ["logo", "tagline"],
    optionalSlots: ["cta", "ctaUrl"],
    layout: { structure: "grid", alignment: "start" },
    html: () =>
      `<footer class="ftr ftr-e-01" data-template-id="ftr-e-01-logo-bar" data-section="footer">${container(
        "ftr-logo-bar",
        [
          text("span", "ftr-logo-mark", "logo"),
          text("p", "ftr-subline", "tagline"),
          '<a class="ftr-pill" data-slot="cta" data-type="text" href="{{ctaUrl}}">{{cta}}</a>',
        ].join("")
      )}</footer>`,
  },
  {
    id: "ftr-e-02-glass-card",
    group: "E",
    name: "Glass Card",
    description: "Floating glass card closure with headline and CTA.",
    tags: ["glass", "premium", "cta"],
    requiredSlots: ["headline", "cta"],
    optionalSlots: ["ctaUrl"],
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-e-02" data-template-id="ftr-e-02-glass-card" data-section="footer">${container(
        "ftr-glass-card",
        container(
          "ftr-stack ftr-stack--center",
          [text("p", "ftr-headline", "headline"), '<a class="ftr-pill" data-slot="cta" data-type="text" href="{{ctaUrl}}">{{cta}}</a>'].join("")
        )
      )}</footer>`,
  },
  {
    id: "ftr-e-03-accent-rail",
    group: "E",
    name: "Accent Rail",
    description: "Left accent rail with headline and subline.",
    tags: ["accent", "premium", "rail"],
    requiredSlots: ["headline", "subline"],
    optionalSlots: [],
    layout: { structure: "split", alignment: "start" },
    html: () =>
      `<footer class="ftr ftr-e-03" data-template-id="ftr-e-03-accent-rail" data-section="footer">${container(
        "ftr-accent-rail",
        [
          '<div class="ftr-accent-rail-bar" aria-hidden="true"></div>',
          container(
            "ftr-stack ftr-stack--start",
            [text("p", "ftr-headline", "headline"), text("p", "ftr-subline", "subline")].join("")
          ),
        ].join("")
      )}</footer>`,
  },
  {
    id: "ftr-e-04-framework-badge",
    group: "E",
    name: "Framework Badge",
    description: "Framework badge with closure headline.",
    tags: ["badge", "framework", "premium"],
    requiredSlots: ["badge", "headline"],
    optionalSlots: [],
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-e-04" data-template-id="ftr-e-04-framework-badge" data-section="footer">${container(
        "ftr-stack ftr-stack--center",
        [text("span", "ftr-framework-badge", "badge"), text("p", "ftr-headline", "headline")].join("")
      )}</footer>`,
  },
  {
    id: "ftr-e-05-logo-cta-split",
    group: "E",
    name: "Logo CTA Split",
    description: "Logo mark, tagline, and pill CTA in a split row.",
    tags: ["logo", "cta", "premium"],
    requiredSlots: ["logo", "tagline", "cta"],
    optionalSlots: ["ctaUrl"],
    layout: { structure: "grid", alignment: "start" },
    html: () =>
      `<footer class="ftr ftr-e-05" data-template-id="ftr-e-05-logo-cta-split" data-section="footer">${container(
        "ftr-logo-cta-split",
        [
          text("span", "ftr-logo-mark", "logo"),
          text("p", "ftr-subline", "tagline"),
          '<a class="ftr-pill" data-slot="cta" data-type="text" href="{{ctaUrl}}">{{cta}}</a>',
        ].join("")
      )}</footer>`,
  },
  {
    id: "ftr-e-06-spotlight-closure",
    group: "E",
    name: "Spotlight Closure",
    description: "Lead + spotlight highlight with subline.",
    tags: ["spotlight", "highlight", "premium"],
    requiredSlots: ["lead", "highlight", "subline"],
    optionalSlots: [],
    layout: { structure: "stack", alignment: "center" },
    html: () =>
      `<footer class="ftr ftr-e-06" data-template-id="ftr-e-06-spotlight-closure" data-section="footer">${container(
        "ftr-stack ftr-stack--center",
        [
          `<p class="ftr-headline" data-type="text"><span data-slot="lead" data-type="text">{{lead}}</span> <span class="ftr-spotlight" data-slot="highlight" data-type="text">{{highlight}}</span></p>`,
          text("p", "ftr-subline", "subline"),
        ].join("")
      )}</footer>`,
  },
];

const SAMPLE_SLOTS = {
  "ftr-a-01-cta-simple": { cta: "Embrace AI in your design flow today" },
  "ftr-a-02-headline-only": {
    headline: "The future of design is fast, efficient, and AI-driven.",
  },
  "ftr-a-03-headline-subline": {
    headline: "The future of design is fast, efficient, and AI-driven.",
    subline: "Don't leave 90% of your operational speed off the table.",
  },
  "ftr-a-04-divider-text": {
    headline: "Build systems that scale — not one-off posts.",
  },
  "ftr-b-01-pill-cta": {
    cta: "Get the full checklist →",
    ctaUrl: "#subscribe",
  },
  "ftr-b-02-dark-contrast-band": {
    headline: "The future of design is fast, efficient, and AI-driven.",
    cta: "Embrace AI In Your Design Flow Today",
    subline: "Don't leave 90% of your operational speed off the table.",
  },
  "ftr-b-03-split-hook-cta": {
    hook: "Want a high-resolution version of this?",
    cta: "Download free PDF",
    ctaUrl: "#download",
  },
  "ftr-b-04-highlight-cta": {
    lead: "Start with",
    highlight: "one workflow",
    cta: "Then automate the rest →",
  },
  "ftr-c-01-follow-author": {
    followPrompt: "Follow",
    authorName: "Jane Doe for more.",
  },
  "ftr-c-02-handle-bar": {
    handle: "@janedoe",
    tagline: "Design systems · AI workflows · LinkedIn growth",
  },
  "ftr-c-03-save-share": {
    prompt: "♻ Repost if this helped · 💾 Save for later",
  },
  "ftr-c-04-newsletter-pill": {
    hook: "Want a high-resolution version of this?",
    linkLabel: "newsletter.example.com/subscribe",
    linkUrl: "#subscribe",
    followPrompt: "Follow",
    authorName: "Jane Doe for more.",
  },
  "ftr-a-05-left-aligned-note": {
    body: "This framework works best when you ship one workflow per week.",
  },
  "ftr-a-06-centered-body-quiet": {
    body: "Quiet systems beat loud hacks. Build the loop, then scale it.",
  },
  "ftr-b-05-cta-subline-stack": {
    cta: "Get the playbook →",
    ctaUrl: "#playbook",
    subline: "Free for the next 48 hours.",
  },
  "ftr-b-06-dual-pill-row": {
    cta: "Start free trial",
    ctaUrl: "#trial",
    linkLabel: "See pricing",
    linkUrl: "#pricing",
  },
  "ftr-c-05-comment-prompt": {
    prompt: "What's your biggest bottleneck? Drop it in the comments.",
  },
  "ftr-c-06-logo-handle": {
    logo: "N",
    handle: "@naplinc",
    tagline: "Infographics · AI workflows · Creator ops",
  },
  "ftr-d-01-single-metric": {
    metric: "327%",
    label: "avg. output increase",
  },
  "ftr-d-02-case-study-line": {
    proofLine: "Used by 500+ design teams in 90 days",
    metric: "4.9★",
  },
  "ftr-d-03-source-credit": {
    source: "Source: Naplinc internal benchmark, Q1 2026",
    credit: "Framework adapted from Jane Doe",
  },
  "ftr-d-04-proof-metric-cta": {
    proofLine: "Teams save 12 hrs/week",
    metric: "12h",
    cta: "See how →",
    ctaUrl: "#demo",
  },
  "ftr-d-05-disclaimer": {
    disclaimer: "Not financial advice. Results vary by team size and workflow maturity.",
  },
  "ftr-d-06-dual-metric": {
    metric: "3×",
    label: "faster drafts",
    metric2: "47%",
    label2: "less rework",
  },
  "ftr-e-01-logo-bar": {
    logo: "N",
    tagline: "Ship infographics 10× faster with Naplinc",
    cta: "Try free →",
    ctaUrl: "#signup",
  },
  "ftr-e-02-glass-card": {
    headline: "Ready to automate your design ops?",
    cta: "Start building →",
    ctaUrl: "#start",
  },
  "ftr-e-03-accent-rail": {
    headline: "Systems beat motivation every time.",
    subline: "Save this framework and reuse it weekly.",
  },
  "ftr-e-04-framework-badge": {
    badge: "FRAMEWORK #07",
    headline: "The 3-layer content engine",
  },
  "ftr-e-05-logo-cta-split": {
    logo: "N",
    tagline: "Built for creators who publish weekly",
    cta: "Join waitlist",
    ctaUrl: "#waitlist",
  },
  "ftr-e-06-spotlight-closure": {
    lead: "Your next post should",
    highlight: "close the loop",
    subline: "Hook → proof → one clear action.",
  },
};

function writeTemplate(template) {
  const dir = path.join(OUTPUT, template.id);
  fs.mkdirSync(dir, { recursive: true });

  const manifest = createManifest(template);
  const html = template.html();
  const css = createTemplateCss(template);

  fs.writeFileSync(path.join(dir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  fs.writeFileSync(path.join(dir, "template.html"), `${html}\n`);
  fs.writeFileSync(path.join(dir, "template.css"), `${css}\n`);
}

function main() {
  fs.mkdirSync(OUTPUT, { recursive: true });

  for (const template of TEMPLATE_DEFS) {
    writeTemplate(template);
  }

  const catalog = {
    schemaVersion: 1,
    section: "footer",
    generatedAt: new Date().toISOString(),
    templates: TEMPLATE_DEFS.map(createCatalogEntry),
  };

  fs.writeFileSync(CATALOG_PATH, `${JSON.stringify(catalog, null, 2)}\n`);
  fs.mkdirSync(path.dirname(SAMPLE_SLOTS_PATH), { recursive: true });
  fs.writeFileSync(SAMPLE_SLOTS_PATH, `${JSON.stringify(SAMPLE_SLOTS, null, 2)}\n`);

  console.log(
    `Generated ${TEMPLATE_DEFS.length} footer templates in ${OUTPUT}`
  );
}

main();
