import { HumanMessage } from "@langchain/core/messages";
import { env } from "../../../config/env";
import { nanoid } from "../../../lib/nanoid";
import { hasLlm } from "../../../lib/llm";
import { composePostDocument } from "../../templates/composePostDocument";
import { createBodyComposerAgent } from "./agent";
import { extractStreamContentDelta } from "../../agentsV2/shared/streaming/extractStreamContentDelta";
import { assemblePostDesignFromContentPlan } from "./lib/assemblePostDesignFromContentPlan";
import { assemblePostDesignFromPreviewCache } from "./lib/assemblePostDesignFromPreviewCache";
import { validateBodyHtml } from "./lib/validateBodyHtml";
import type { BodyComposerStreamEvent } from "./bodyComposer.events";
import { bodyComposerRunInputSchema } from "./schemas/postDesignSpec.schema";
import { postDesignSpecSchema } from "./schemas/postDesignSpec.schema";
import type { PostDesignSpec } from "./schemas/postDesignSpec.schema";
import type { BodyComposerRunContext } from "./types";
import type { RunBodyComposerResult } from "./runBodyComposer";

function previewJson(x: unknown, max = 400): string {
  try {
    const s = typeof x === "string" ? x : JSON.stringify(x);
    return s.length > max ? `${s.slice(0, max)}…` : s;
  } catch {
    return "";
  }
}

function tryFinishFromPreviewCache(
  runContext: BodyComposerRunContext,
  finish: (
    postDesign: PostDesignSpec,
    document: { html: string; css: string },
    usedFallback: boolean,
    warning?: string
  ) => RunBodyComposerResult,
  composeFromSpec: (postDesign: PostDesignSpec) => {
    html: string;
    css: string;
  },
  warning?: string
): RunBodyComposerResult | null {
  const assembled = assemblePostDesignFromPreviewCache(runContext);
  if (!assembled) return null;
  const check = validateBodyHtml({
    html: assembled.body.html,
    css: assembled.body.css,
    preset: assembled.preset,
  });
  if (!check.ok) return null;
  return finish(
    assembled,
    composeFromSpec(assembled),
    false,
    warning ??
      "Assembled PostDesignSpec from Agent 2 preview cache (agent did not call finalize_post_design)."
  );
}

export async function streamBodyComposer(params: {
  input: { contentPlan: unknown };
  send: (ev: BodyComposerStreamEvent) => void;
  runId?: string;
  signal?: AbortSignal;
}): Promise<RunBodyComposerResult> {
  const { contentPlan } = bodyComposerRunInputSchema.parse(params.input);
  const runId = params.runId ?? nanoid(16);
  const now = () => new Date().toISOString();
  const { send } = params;

  send({
    type: "run_started",
    runId,
    timestamp: now(),
    title: contentPlan.title,
  });

  const finish = (
    postDesign: PostDesignSpec,
    document: { html: string; css: string },
    usedFallback: boolean,
    warning?: string
  ): RunBodyComposerResult => {
    send({
      type: "post_design.ready",
      runId,
      timestamp: now(),
      postDesign,
      usedFallback,
    });
    send({
      type: "composition.document.ready",
      runId,
      timestamp: now(),
      html: document.html,
      css: document.css,
      postDesign,
    });
    send({
      type: "run_finished",
      runId,
      timestamp: now(),
      usedFallback,
      warning,
    });
    return { postDesign, document, usedFallback, warning };
  };

  const composeFromSpec = (postDesign: PostDesignSpec) =>
    composePostDocument({
      preset: postDesign.preset,
      header: {
        templateId: postDesign.header.templateId,
        slots: postDesign.header.slots,
      },
      footer: {
        templateId: postDesign.footer.templateId,
        slots: postDesign.footer.slots,
      },
      bodyHtml: postDesign.body.html,
      bodyCss: postDesign.body.css,
    });

  const finishWithDeterministicFallback = (
    warning: string
  ): RunBodyComposerResult => {
    const postDesign = assemblePostDesignFromContentPlan(contentPlan);
    return finish(postDesign, composeFromSpec(postDesign), true, warning);
  };

  if (!hasLlm()) {
    return finishWithDeterministicFallback(
      "OPENAI_API_KEY not configured; used deterministic fallback."
    );
  }

  const bundle = createBodyComposerAgent(contentPlan);

  try {
    const stream = await bundle.agent.streamEvents(
      { messages: [new HumanMessage(bundle.userMessage)] },
      {
        version: "v2",
        signal: params.signal,
        recursionLimit: env.BODY_COMPOSER_RECURSION_LIMIT,
      }
    );

    for await (const ev of stream) {
      if (ev.event === "on_chat_model_stream") {
        const { text, reasoning } = extractStreamContentDelta(ev.data?.chunk);
        if (reasoning) {
          send({
            type: "reasoning_delta",
            runId,
            timestamp: now(),
            text: reasoning,
          });
        }
        if (text) {
          send({
            type: "assistant_delta",
            runId,
            timestamp: now(),
            text,
          });
        }
      } else if (ev.event === "on_tool_start") {
        const toolName = String(ev.name ?? "");
        send({
          type: "tool_call_started",
          runId,
          timestamp: now(),
          toolName,
          inputPreview: previewJson(ev.data?.input),
        });
      } else if (ev.event === "on_tool_end") {
        const toolName = String(ev.name ?? "");
        const outputStr = String(ev.data?.output ?? "");
        send({
          type: "tool_call_completed",
          runId,
          timestamp: now(),
          toolName,
          preview: previewJson(ev.data?.output),
        });
        if (toolName.startsWith("preview_")) {
          let templateId = "see_tool_output";
          try {
            const out = JSON.parse(outputStr) as { templateId?: string };
            if (out.templateId) templateId = out.templateId;
          } catch {
            /* ignore */
          }
          send({
            type: "template.preview.completed",
            runId,
            timestamp: now(),
            registry: toolName.replace("preview_", "").replace("_html", ""),
            templateId,
          });
        }
        if (toolName.startsWith("select_")) {
          try {
            const out = JSON.parse(outputStr) as { templateId?: string };
            if (out.templateId) {
              const band = toolName.includes("header")
                ? "header"
                : toolName.includes("footer")
                  ? "footer"
                  : "body";
              const registry = toolName.includes("header")
                ? "header"
                : toolName.includes("footer")
                  ? "footer"
                  : toolName.includes("card")
                    ? "card"
                    : "template";
              send({
                type: "template.selected",
                runId,
                timestamp: now(),
                band,
                registry,
                templateId: out.templateId,
              });
            }
          } catch {
            /* ignore */
          }
        }
        if (toolName === "validate_body_html") {
          try {
            const out = JSON.parse(String(ev.data?.output ?? "{}")) as {
              ok?: boolean;
            };
            send({
              type: "body.validation.completed",
              runId,
              timestamp: now(),
              ok: out.ok === true,
            });
          } catch {
            /* ignore */
          }
        }
      }
    }

    if (bundle.deps.runContext.finalizedSpec) {
      const parsed = postDesignSpecSchema.parse(
        bundle.deps.runContext.finalizedSpec
      );
      const rowCount = parsed.bodyComposition?.rows.length ?? 0;
      const cellCount =
        parsed.bodyComposition?.rows.reduce((n, r) => n + r.cells.length, 0) ??
        0;
      send({
        type: "body.assembly.completed",
        runId,
        timestamp: now(),
        rowCount,
        cellCount,
      });
      const document =
        bundle.deps.runContext.composedDocument ?? composeFromSpec(parsed);
      return finish(parsed, document, false);
    }

    const fromCache = tryFinishFromPreviewCache(
      bundle.deps.runContext,
      finish,
      composeFromSpec
    );
    if (fromCache) {
      const parsed = postDesignSpecSchema.parse(fromCache.postDesign);
      send({
        type: "body.assembly.completed",
        runId,
        timestamp: now(),
        rowCount: parsed.bodyComposition?.rows.length ?? 0,
        cellCount:
          parsed.bodyComposition?.rows.reduce(
            (n, r) => n + r.cells.length,
            0
          ) ?? 0,
      });
      return fromCache;
    }

    return finishWithDeterministicFallback(
      "Agent did not finalize; used deterministic fallback."
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Body composer failed";
    send({
      type: "error",
      runId,
      timestamp: now(),
      message,
    });

    const fromCache = tryFinishFromPreviewCache(
      bundle.deps.runContext,
      finish,
      composeFromSpec,
      /recursion limit/i.test(message)
        ? `Recursion limit reached; assembled from preview cache. ${message}`
        : undefined
    );
    if (fromCache) return fromCache;

    return finishWithDeterministicFallback(message);
  }
}
