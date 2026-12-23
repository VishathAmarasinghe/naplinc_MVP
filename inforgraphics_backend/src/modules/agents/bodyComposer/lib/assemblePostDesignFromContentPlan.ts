import { getAgentCanvasContext } from "../../../../config/agentCanvasContext";
import {
  listCardTemplates,
  listFooterTemplates,
  listHeaderTemplates,
} from "../../shared/services/templateCatalog.service";
import type { ContentPlan, ContentPlanSection } from "../../contentStrategist/schemas/contentPlan.schema";
import type { PostDesignSpec } from "../schemas/postDesignSpec.schema";
import { previewCardHtml } from "../../../templates/cards/loadCard";
import {
  footerSlotsFromPlan,
  headerSlotsFromPlan,
  slotsFromSectionContent,
} from "./contentPlanSlots";

type ColumnContent = { title?: string; items?: string[] };

function isTwoColumnSection(section: ContentPlanSection): boolean {
  const intent = section.layoutIntent.toLowerCase();
  if (/2\s*col|two\s+(equal\s+)?columns|two-column/.test(intent)) {
    return true;
  }
  const c = section.content;
  return (
    c.leftColumn != null &&
    typeof c.leftColumn === "object" &&
    c.rightColumn != null &&
    typeof c.rightColumn === "object"
  );
}

function defaultColumnTitle(
  section: ContentPlanSection,
  side: "leftColumn" | "rightColumn"
): string {
  const intent = section.layoutIntent.toLowerCase();
  if (side === "leftColumn") {
    if (/component|part|without|before|pros|do\b/.test(intent)) {
      return "Components";
    }
    return "Column A";
  }
  if (/function|how they work|with|after|cons|avoid/.test(intent)) {
    return "How it works";
  }
  return "Column B";
}

function readColumn(
  content: Record<string, unknown>,
  key: "leftColumn" | "rightColumn",
  section: ContentPlanSection
): ColumnContent {
  const col = content[key];
  if (!col || typeof col !== "object") return {};
  const rec = col as Record<string, unknown>;
  const items = Array.isArray(rec.items)
    ? rec.items
        .map((x) => {
          if (typeof x === "string") return x.trim();
          if (x && typeof x === "object") {
            const row = x as Record<string, unknown>;
            const title = typeof row.title === "string" ? row.title.trim() : "";
            const desc =
              typeof row.description === "string" ? row.description.trim() : "";
            return [title, desc].filter(Boolean).join(": ");
          }
          return "";
        })
        .filter(Boolean)
    : [];
  const columnTitle =
    typeof rec.title === "string"
      ? rec.title
      : typeof rec.label === "string"
        ? rec.label
        : typeof rec.headerLabel === "string"
          ? rec.headerLabel
          : undefined;
  return {
    title: columnTitle ?? defaultColumnTitle(section, key),
    items,
  };
}

function slotsForItemListCard(
  headerTitle: string,
  items: string[]
): { templateId: string; slots: Record<string, unknown> } {
  const capped = items.slice(0, 3);
  if (capped.length <= 2) {
    const slots: Record<string, unknown> = {
      headerTitle: headerTitle.slice(0, 120),
    };
    capped.forEach((text, i) => {
      const n = i + 1;
      slots[`item${n}Number`] = String(n);
      slots[`item${n}Title`] = text.slice(0, 100);
      slots[`item${n}Body`] = "";
    });
    return { templateId: "crd-02-rules-list", slots };
  }

  const slots: Record<string, unknown> = {
    headerTitle: headerTitle.slice(0, 120),
  };
  capped.forEach((text, i) => {
    const n = i + 1;
    slots[`item${n}Number`] = String(n);
    slots[`item${n}Title`] = text.slice(0, 80);
    slots[`item${n}Body`] = "";
  });
  return { templateId: "crd-01-stat-list", slots };
}

function pickHeaderTemplateId(plan: ContentPlan): string {
  const header = plan.sections.find((s) => s.band === "header");
  const c = header?.content ?? {};
  const hasSubtitle = typeof c.subtitle === "string" && c.subtitle.trim().length > 0;
  const templates = listHeaderTemplates({ limit: 40 }).templates;
  if (hasSubtitle) {
    const match = templates.find((t) => t.id.includes("title-subtitle"));
    if (match) return match.id;
  }
  return templates[0]?.id ?? "hdr-a-02-title-subtitle";
}

function pickFooterTemplateId(): string {
  return (
    listFooterTemplates({ closureIntent: "conversion", limit: 1 }).templates[0]?.id ??
    "ftr-a-01-cta-simple"
  );
}

function buildBodyRow(section: ContentPlanSection): {
  html: string;
  composition: NonNullable<PostDesignSpec["bodyComposition"]>["rows"][number];
} {
  const rowId = section.id;

  if (isTwoColumnSection(section)) {
    const left = readColumn(section.content, "leftColumn", section);
    const right = readColumn(section.content, "rightColumn", section);
    const leftPick = slotsForItemListCard(
      left.title ?? defaultColumnTitle(section, "leftColumn"),
      left.items.length ? left.items : ["—"]
    );
    const rightPick = slotsForItemListCard(
      right.title ?? defaultColumnTitle(section, "rightColumn"),
      right.items.length ? right.items : ["—"]
    );
    const leftPreview = previewCardHtml(leftPick.templateId, leftPick.slots);
    const rightPreview = previewCardHtml(rightPick.templateId, rightPick.slots);

    return {
      html: `
<div class="body-row body-row--2col" data-type="container" data-slot="${rowId}">
  <div class="body-cell" data-slot="${rowId}_left">${leftPreview.html}</div>
  <div class="body-cell" data-slot="${rowId}_right">${rightPreview.html}</div>
</div>`.trim(),
      composition: {
        rowId,
        layoutClass: "body-row--2col",
        cells: [
          {
            cellId: "left",
            registry: "card",
            templateId: leftPick.templateId,
            slots: leftPick.slots,
          },
          {
            cellId: "right",
            registry: "card",
            templateId: rightPick.templateId,
            slots: rightPick.slots,
          },
        ],
      },
    };
  }

  const cards = listCardTemplates({ limit: 30 }).templates;
  const cardId = cards[0]?.id ?? "crd-01-stat-list";
  const slots = slotsFromSectionContent(section);
  const preview = previewCardHtml(cardId, slots);

  return {
    html: `
<div class="body-row body-row--1col" data-type="container" data-slot="${rowId}">
  <div class="body-cell" data-slot="${rowId}_main">${preview.html}</div>
</div>`.trim(),
    composition: {
      rowId,
      layoutClass: "body-row--1col",
      cells: [{ cellId: "main", registry: "card", templateId: cardId, slots }],
    },
  };
}

const BODY_CSS = `
.infographic-body {
  display: grid;
  gap: var(--hdr-section-gap, 16px);
  min-height: 0;
  flex: 1;
  color: var(--ink);
}
.body-row--1col { display: grid; grid-template-columns: 1fr; gap: 12px; }
.body-row--2col { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.body-cell { min-width: 0; }
`.trim();

/**
 * Deterministic PostDesignSpec from ContentPlan (no LLM tool loop).
 * Handles header/footer slots, 2-column comparison body, and single-column rows.
 */
export function assemblePostDesignFromContentPlan(
  plan: ContentPlan
): PostDesignSpec {
  const preset = plan.canvasPreset;
  const canvas = getAgentCanvasContext(preset);

  const bodySections = plan.sections
    .filter((s) => s.band === "body")
    .sort((a, b) => a.order - b.order);

  const rowHtmlParts: string[] = [];
  const compositionRows: NonNullable<PostDesignSpec["bodyComposition"]>["rows"] =
    [];

  for (const section of bodySections) {
    const built = buildBodyRow(section);
    rowHtmlParts.push(built.html);
    compositionRows.push(built.composition);
  }

  const bodyHtml = `<section class="infographic-body" data-type="container">\n${rowHtmlParts.join("\n")}\n</section>`;

  return {
    schemaVersion: 2,
    preset,
    canvas: { widthPx: canvas.widthPx, heightPx: canvas.heightPx },
    header: {
      source: "template",
      templateId: pickHeaderTemplateId(plan),
      slots: headerSlotsFromPlan(plan),
    },
    body: { html: bodyHtml, css: BODY_CSS },
    bodyComposition: { rows: compositionRows },
    footer: {
      source: "template",
      templateId: pickFooterTemplateId(),
      slots: footerSlotsFromPlan(plan),
    },
    layoutRationale:
      "Emergency fallback assembly (Agent 2 LLM did not finalize or API unavailable).",
    chatSummary: plan.chatSummary,
  };
}
