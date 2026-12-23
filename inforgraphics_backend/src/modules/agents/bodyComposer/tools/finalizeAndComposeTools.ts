import { z } from "zod";
import { tool } from "langchain";
import { getAgentCanvasContext } from "../../../../config/agentCanvasContext";
import { composePostDocument } from "../../../templates/composePostDocument";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import type { BodyComposerDeps } from "../deps";
import { validateBodyHtml } from "../lib/validateBodyHtml";
import {
  postDesignSpecSchema,
  type PostDesignSpec,
} from "../schemas/postDesignSpec.schema";
import { assemblePostDesignFromPreviewCache } from "../lib/assemblePostDesignFromPreviewCache";
import { MAX_FINALIZE_POST_DESIGN_ATTEMPTS } from "../types";

export function createValidateBodyHtmlTool(deps: BodyComposerDeps) {
  return tool(
    async (args) => {
      const { html, css } = unwrapToolArgs<{ html: string; css: string }>(args);
      const result = validateBodyHtml({
        html,
        css,
        preset: deps.runContext.contentPlan.canvasPreset,
      });
      return JSON.stringify(result);
    },
    {
      name: "validate_body_html",
      description: "Validate body HTML/CSS for canvas fit and theme rules.",
      schema: z.object({
        html: z.string(),
        css: z.string(),
      }),
    }
  );
}

export function createFinalizePostDesignTool(deps: BodyComposerDeps) {
  return tool(
    async (args) => {
      deps.runContext.finalizeAttempts += 1;
      const attempt = deps.runContext.finalizeAttempts;

      if (attempt > MAX_FINALIZE_POST_DESIGN_ATTEMPTS) {
        return JSON.stringify({
          ok: false,
          errors: [`Max finalize attempts (${MAX_FINALIZE_POST_DESIGN_ATTEMPTS}) exceeded`],
          attempt,
        });
      }

      const raw = unwrapToolArgs<PostDesignSpec>(args);
      const canvasCtx = getAgentCanvasContext(raw.preset);
      const normalized = {
        ...raw,
        schemaVersion: 2 as const,
        canvas: raw.canvas ?? {
          widthPx: canvasCtx.widthPx,
          heightPx: canvasCtx.heightPx,
        },
      };

      const parsed = postDesignSpecSchema.safeParse(normalized);
      if (!parsed.success) {
        return JSON.stringify({
          ok: false,
          errors: parsed.error.issues.map(
            (i) => `${i.path.join(".")}: ${i.message}`
          ),
          attempt,
        });
      }

      const bodyCheck = validateBodyHtml({
        html: parsed.data.body.html,
        css: parsed.data.body.css,
        preset: parsed.data.preset,
      });
      if (!bodyCheck.ok) {
        return JSON.stringify({
          ok: false,
          errors: bodyCheck.errors,
          warnings: bodyCheck.warnings,
          attempt,
        });
      }

      deps.runContext.finalizedSpec = parsed.data;
      return JSON.stringify({
        ok: true,
        postDesign: parsed.data,
        warnings: bodyCheck.warnings,
        message: "PostDesignSpec accepted.",
      });
    },
    {
      name: "finalize_post_design",
      description:
        "Submit final PostDesignSpec with body.html, body.css, header, footer. Required to finish.",
      schema: postDesignSpecSchema,
    }
  );
}

export function createAssemblePostDesignFromPreviewsTool(deps: BodyComposerDeps) {
  return tool(
    async () => {
      const assembled = assemblePostDesignFromPreviewCache(deps.runContext);
      if (!assembled) {
        return JSON.stringify({
          ok: false,
          error:
            "No cell previews found. Call preview_card_html with cellId per body cell first.",
        });
      }

      const bodyCheck = validateBodyHtml({
        html: assembled.body.html,
        css: assembled.body.css,
        preset: assembled.preset,
      });
      if (!bodyCheck.ok) {
        return JSON.stringify({
          ok: false,
          errors: bodyCheck.errors,
          warnings: bodyCheck.warnings,
        });
      }

      deps.runContext.finalizedSpec = assembled;
      return JSON.stringify({
        ok: true,
        postDesign: assembled,
        message:
          "PostDesignSpec assembled from preview cache. Stop — do not call more preview tools.",
      });
    },
    {
      name: "assemble_post_design_from_previews",
      description:
        "One-shot finish: build PostDesignSpec from preview_header/footer/card HTML already in cache. Call after all cells previewed. Preferred over manual finalize when previews are ready.",
      schema: z.object({}),
    }
  );
}

export function createComposePostDocumentTool(deps: BodyComposerDeps) {
  return tool(
    async () => {
      const spec = deps.runContext.finalizedSpec;
      if (!spec) {
        return JSON.stringify({
          ok: false,
          error: "Call finalize_post_design before compose_post_document.",
        });
      }

      const composed = composePostDocument({
        preset: spec.preset,
        header: {
          templateId: spec.header.templateId,
          slots: spec.header.slots,
        },
        footer: {
          templateId: spec.footer.templateId,
          slots: spec.footer.slots,
        },
        bodyHtml: spec.body.html,
        bodyCss: spec.body.css,
      });

      deps.runContext.composedDocument = composed;
      return JSON.stringify({ ok: true, ...composed });
    },
    {
      name: "compose_post_document",
      description:
        "Merge header + body + footer into full iframe html/css (deterministic).",
      schema: z.object({}),
    }
  );
}
