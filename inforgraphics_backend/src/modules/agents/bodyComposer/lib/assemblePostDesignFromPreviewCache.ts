import { getAgentCanvasContext } from "../../../../config/agentCanvasContext";
import type { ContentPlan, ContentPlanSection } from "../../contentStrategist/schemas/contentPlan.schema";
import type { BodyComposerRunContext, BodyCellPreview } from "../types";
import type { PostDesignSpec } from "../schemas/postDesignSpec.schema";
import {
  footerSlotsFromPlan,
  headerSlotsFromPlan,
} from "./contentPlanSlots";
import { assemblePostDesignFromContentPlan } from "./assemblePostDesignFromContentPlan";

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
.body-row--3col { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; }
.body-cell { min-width: 0; }
`.trim();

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

function pickCell(
  ctx: BodyComposerRunContext,
  ...keys: string[]
): BodyCellPreview | undefined {
  for (const key of keys) {
    const hit = ctx.cellPreviews[key];
    if (hit?.html?.trim()) return hit;
  }
  return undefined;
}

function rowFromSection(
  section: ContentPlanSection,
  ctx: BodyComposerRunContext
): {
  html: string;
  composition: NonNullable<PostDesignSpec["bodyComposition"]>["rows"][number];
} | null {
  const rowId = section.id;

  if (isTwoColumnSection(section)) {
    const left =
      pickCell(ctx, `${rowId}_left`, `${rowId}_leftColumn`, "left") ??
      pickCell(ctx, rowId);
    const right = pickCell(ctx, `${rowId}_right`, `${rowId}_rightColumn`, "right");
    if (!left?.html || !right?.html) {
      if (left?.html && !right?.html) {
        return oneColRow(rowId, left);
      }
      return null;
    }
    return {
      html: `
<div class="body-row body-row--2col" data-type="container" data-slot="${rowId}">
  <div class="body-cell" data-slot="${rowId}_left">${left.html}</div>
  <div class="body-cell" data-slot="${rowId}_right">${right.html}</div>
</div>`.trim(),
      composition: {
        rowId,
        layoutClass: "body-row--2col",
        cells: [
          {
            cellId: "left",
            registry: "card",
            templateId: left.templateId,
            slots: left.slots,
          },
          {
            cellId: "right",
            registry: "card",
            templateId: right.templateId,
            slots: right.slots,
          },
        ],
      },
    };
  }

  const main = pickCell(ctx, `${rowId}_main`, rowId, "main");
  if (!main?.html) return null;
  return oneColRow(rowId, main);
}

function oneColRow(
  rowId: string,
  cell: BodyCellPreview
): {
  html: string;
  composition: NonNullable<PostDesignSpec["bodyComposition"]>["rows"][number];
} {
  return {
    html: `
<div class="body-row body-row--1col" data-type="container" data-slot="${rowId}">
  <div class="body-cell" data-slot="${rowId}_main">${cell.html}</div>
</div>`.trim(),
    composition: {
      rowId,
      layoutClass: "body-row--1col",
      cells: [
        {
          cellId: "main",
          registry: "card",
          templateId: cell.templateId,
          slots: cell.slots,
        },
      ],
    },
  };
}

/**
 * Build PostDesignSpec from Agent 2 preview cache (after tool loop, before full finalize).
 */
export function assemblePostDesignFromPreviewCache(
  ctx: BodyComposerRunContext
): PostDesignSpec | null {
  const plan = ctx.contentPlan;
  const hasCells = Object.keys(ctx.cellPreviews).length > 0;
  if (!hasCells && !ctx.headerSelection && !ctx.footerSelection) {
    return null;
  }

  const fallback = assemblePostDesignFromContentPlan(plan);
  const bodySections = plan.sections
    .filter((s) => s.band === "body")
    .sort((a, b) => a.order - b.order);

  const rowHtmlParts: string[] = [];
  const compositionRows: NonNullable<PostDesignSpec["bodyComposition"]>["rows"] =
    [];

  for (const section of bodySections) {
    const built = rowFromSection(section, ctx);
    if (built) {
      rowHtmlParts.push(built.html);
      compositionRows.push(built.composition);
    } else {
      const fbRow = fallback.bodyComposition?.rows.find(
        (r) => r.rowId === section.id
      );
      const fbHtml = extractRowHtmlFromFallback(fallback.body.html, section.id);
      if (fbRow && fbHtml) {
        rowHtmlParts.push(fbHtml);
        compositionRows.push(fbRow);
      }
    }
  }

  if (rowHtmlParts.length === 0 && !hasCells) return null;

  const canvas = getAgentCanvasContext(plan.canvasPreset);
  const bodyHtml = `<section class="infographic-body" data-type="container">\n${rowHtmlParts.join("\n")}\n</section>`;

  return {
    schemaVersion: 2,
    preset: plan.canvasPreset,
    canvas: { widthPx: canvas.widthPx, heightPx: canvas.heightPx },
    header: ctx.headerSelection
      ? {
          source: "template",
          templateId: ctx.headerSelection.templateId,
          slots: ctx.headerSelection.slots,
        }
      : fallback.header,
    body: { html: bodyHtml, css: BODY_CSS },
    bodyComposition: { rows: compositionRows },
    footer: ctx.footerSelection
      ? {
          source: "template",
          templateId: ctx.footerSelection.templateId,
          slots: ctx.footerSelection.slots,
        }
      : fallback.footer,
    layoutRationale:
      "Assembled from Agent 2 template previews (preview cache) after tool workflow.",
    chatSummary: plan.chatSummary,
  };
}

function extractRowHtmlFromFallback(
  bodyHtml: string,
  rowId: string
): string | null {
  const chunks = bodyHtml.split(/(?=<div class="body-row)/i);
  const row = chunks.find((c) => c.includes(`data-slot="${rowId}"`));
  return row?.trim() ?? null;
}
