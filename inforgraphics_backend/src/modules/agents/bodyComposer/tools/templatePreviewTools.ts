import { z } from "zod";
import { tool } from "langchain";
import { previewCardHtml, loadCardBundle } from "../../../templates/cards/loadCard";
import { validateCardSlots } from "../../../templates/cards/renderCard";
import { previewDiagramHtml, loadDiagramBundle } from "../../../templates/diagrams/loadDiagram";
import { previewHeaderHtml } from "../../../templates/headers/loadHeader";
import { previewFooterHtml } from "../../../templates/footers/loadFooter";
import { previewSvgDiagramHtml } from "../../../templates/svg/loadSvgDiagram";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import type { BodyComposerDeps } from "../deps";

const slotsSchema = z.record(z.unknown()).optional();

export function createPreviewCardHtmlTool(deps: BodyComposerDeps) {
  return tool(
    async (args) => {
      const { templateId, slots = {}, cellId } = unwrapToolArgs<{
        templateId: string;
        slots?: Record<string, unknown>;
        cellId?: string;
      }>(args);
      const result = previewCardHtml(templateId, slots);
      const key = `card:${templateId}`;
      deps.runContext.previewCache[key] = result;
      if (cellId?.trim()) {
        deps.runContext.cellPreviews[cellId.trim()] = {
          templateId,
          slots,
          html: result.html,
        };
      }
      return JSON.stringify({ ok: true, ...result, cellId: cellId ?? null });
    },
    {
      name: "preview_card_html",
      description:
        "Render a card template (crd-*) to HTML+CSS. Call before placing HTML in body.",
      schema: z.object({
        templateId: z.string(),
        slots: slotsSchema,
        cellId: z.string().optional(),
      }),
    }
  );
}

export function createPreviewHtmlDiagramHtmlTool(deps: BodyComposerDeps) {
  return tool(
    async (args) => {
      const { templateId, slots = {} } = unwrapToolArgs<{
        templateId: string;
        slots?: Record<string, unknown>;
      }>(args);
      const result = previewDiagramHtml(templateId, slots);
      deps.runContext.previewCache[`diagram:${templateId}`] = result;
      return JSON.stringify({ ok: true, ...result });
    },
    {
      name: "preview_html_diagram_html",
      description: "Render an HTML diagram template (diag-*) fragment.",
      schema: z.object({
        templateId: z.string(),
        slots: slotsSchema,
      }),
    }
  );
}

export function createPreviewSvgDiagramHtmlTool(deps: BodyComposerDeps) {
  return tool(
    async (args) => {
      const { templateId, slots = {} } = unwrapToolArgs<{
        templateId: string;
        slots?: Record<string, unknown>;
      }>(args);
      const result = previewSvgDiagramHtml(templateId, slots);
      deps.runContext.previewCache[`svg:${templateId}`] = result;
      return JSON.stringify({ ok: true, ...result });
    },
    {
      name: "preview_svg_diagram_html",
      description: "Render an SVG diagram registry entry as HTML fragment.",
      schema: z.object({
        templateId: z.string(),
        slots: slotsSchema,
      }),
    }
  );
}

export function createPreviewHeaderHtmlTool(deps: BodyComposerDeps) {
  return tool(
    async (args) => {
      const { templateId, slots = {} } = unwrapToolArgs<{
        templateId: string;
        slots?: Record<string, unknown>;
      }>(args);
      const result = previewHeaderHtml(templateId, slots);
      deps.runContext.headerSelection = { templateId, slots };
      return JSON.stringify({ ok: true, ...result });
    },
    {
      name: "preview_header_html",
      description: "Render header template fragment for inspection.",
      schema: z.object({
        templateId: z.string(),
        slots: slotsSchema,
      }),
    }
  );
}

export function createPreviewFooterHtmlTool(deps: BodyComposerDeps) {
  return tool(
    async (args) => {
      const { templateId, slots = {} } = unwrapToolArgs<{
        templateId: string;
        slots?: Record<string, unknown>;
      }>(args);
      const result = previewFooterHtml(templateId, slots);
      deps.runContext.footerSelection = { templateId, slots };
      return JSON.stringify({ ok: true, ...result });
    },
    {
      name: "preview_footer_html",
      description: "Render footer template fragment for inspection.",
      schema: z.object({
        templateId: z.string(),
        slots: slotsSchema,
      }),
    }
  );
}

export function createBindCardSlotsTool() {
  return tool(
    async (args) => {
      const { templateId, slots } = unwrapToolArgs<{
        templateId: string;
        slots: Record<string, unknown>;
      }>(args);
      const bundle = loadCardBundle(templateId);
      const validation = validateCardSlots(bundle.manifest, slots);
      return JSON.stringify({
        ok: validation.valid,
        templateId,
        slots,
        validation,
      });
    },
    {
      name: "bind_card_slots",
      description: "Validate slot payload for a card template before preview/finalize.",
      schema: z.object({
        templateId: z.string(),
        slots: z.record(z.unknown()),
      }),
    }
  );
}

export function createBindDiagramSlotsTool() {
  return tool(
    async (args) => {
      const { templateId, slots } = unwrapToolArgs<{
        templateId: string;
        slots: Record<string, unknown>;
      }>(args);
      return JSON.stringify({ ok: true, templateId, slots });
    },
    {
      name: "bind_diagram_slots",
      description: "Validate/bind slots for an HTML diagram template.",
      schema: z.object({
        templateId: z.string(),
        slots: z.record(z.unknown()),
      }),
    }
  );
}

export function createSelectHeaderTemplateTool() {
  return tool(
    async (args) => {
      const { candidates } = unwrapToolArgs<{ candidates: string[] }>(args);
      const selected = candidates.find((id) => id.startsWith("hdr-")) ?? candidates[0];
      return JSON.stringify({ ok: true, templateId: selected });
    },
    {
      name: "select_header_template",
      description: "Choose one header template id from candidates.",
      schema: z.object({ candidates: z.array(z.string()).min(1) }),
    }
  );
}

export function createSelectFooterTemplateTool() {
  return tool(
    async (args) => {
      const { candidates } = unwrapToolArgs<{ candidates: string[] }>(args);
      const selected = candidates.find((id) => id.startsWith("ftr-")) ?? candidates[0];
      return JSON.stringify({ ok: true, templateId: selected });
    },
    {
      name: "select_footer_template",
      description: "Choose one footer template id from candidates.",
      schema: z.object({ candidates: z.array(z.string()).min(1) }),
    }
  );
}

export function createSelectCardTemplateTool() {
  return tool(
    async (args) => {
      const { candidates } = unwrapToolArgs<{ candidates: string[] }>(args);
      const selected = candidates.find((id) => id.startsWith("crd-")) ?? candidates[0];
      return JSON.stringify({ ok: true, templateId: selected });
    },
    {
      name: "select_card_template",
      description: "Choose one card template id from candidates for a body cell.",
      schema: z.object({
        candidates: z.array(z.string()).min(1),
        cellId: z.string().optional(),
      }),
    }
  );
}

export function createSuggestLayoutCssTool() {
  return tool(
    async (args) => {
      const { columnPattern = "1col" } = unwrapToolArgs<{
        rowIds?: string[];
        columnPattern?: string;
      }>(args);
      const css =
        columnPattern === "2col"
          ? `.body-row--2col { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }`
          : columnPattern === "3col"
            ? `.body-row--3col { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; }`
            : `.body-row--1col { display: grid; grid-template-columns: 1fr; gap: 12px; }`;
      return JSON.stringify({ ok: true, css });
    },
    {
      name: "suggest_layout_css",
      description: "Starter CSS snippet for a body row layout pattern.",
      schema: z.object({
        rowIds: z.array(z.string()).optional(),
        columnPattern: z.enum(["1col", "2col", "3col"]).optional(),
      }),
    }
  );
}
