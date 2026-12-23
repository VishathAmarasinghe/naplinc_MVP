import { nanoid } from "../../../lib/nanoid";
import type { ContentPlan } from "../../agents/contentStrategist/schemas/contentPlan.schema";
import type { BodyComposerStreamEvent } from "../../agents/bodyComposer/bodyComposer.events";
import { streamBodyComposer } from "../../agents/bodyComposer/streamBodyComposer";
import type { AgentsV2StreamEvent } from "../shared/events/pipeline.events";
import { eventTimestamp } from "../shared/events/pipeline.events";
import { userBriefSchema } from "../shared/contracts/userBrief.schema";
import type { DesignBlueprint } from "../shared/contracts/designBlueprint.schema";
import type { SemanticLayoutSpec } from "../shared/contracts/semanticLayoutSpec.schema";
import { streamStrategyPipeline } from "../strategyAgent/streamStrategyPipeline";

type MapBodyComposerContext = {
  contentPlan: ContentPlan;
  latestPostDesign: Record<string, unknown> | null;
};

function mapBodyComposerEvent(
  requestId: string,
  ev: BodyComposerStreamEvent,
  ctx: MapBodyComposerContext
): AgentsV2StreamEvent[] {
  const timestamp = ev.timestamp;
  const base = { requestId, timestamp };

  switch (ev.type) {
    case "tool_call_started":
      return [
        {
          ...base,
          type: "tool_call_started",
          toolName: ev.toolName,
          toolCallId: ev.toolCallId,
          inputPreview: ev.inputPreview,
        },
      ];
    case "tool_call_completed":
      return [
        {
          ...base,
          type: "tool_call_completed",
          toolName: ev.toolName,
          toolCallId: ev.toolCallId,
          preview: ev.preview,
        },
      ];
    case "assistant_delta":
      return [{ ...base, type: "assistant_delta", text: ev.text }];
    case "reasoning_delta":
      return [{ ...base, type: "reasoning_delta", text: ev.text }];
    case "template.preview.completed":
      return [
        {
          ...base,
          type: "template.preview.completed",
          registry: ev.registry,
          templateId: ev.templateId,
          cellId: ev.cellId,
        },
      ];
    case "body.validation.completed":
      return [
        {
          ...base,
          type: "body.validation.completed",
          ok: ev.ok,
        },
      ];
    case "post_design.ready":
      ctx.latestPostDesign = ev.postDesign as Record<string, unknown>;
      return [
        {
          ...base,
          type: "post_design.ready",
          postDesign: ctx.latestPostDesign,
          usedFallback: ev.usedFallback,
        },
      ];
    case "template.selected":
      return [
        {
          ...base,
          type: "template.selected",
          band: ev.band,
          registry: ev.registry,
          templateId: ev.templateId,
          cellId: ev.cellId,
        },
      ];
    case "body.assembly.completed":
      return [
        {
          ...base,
          type: "body.assembly.completed",
          rowCount: ev.rowCount,
          cellCount: ev.cellCount,
        },
      ];
    case "composition.document.ready":
      return [
        {
          ...base,
          type: "composition.document.ready",
          html: ev.html,
          css: ev.css,
          postDesign: (ev.postDesign as Record<string, unknown> | undefined) ??
            ctx.latestPostDesign ??
            undefined,
          contentPlan: ctx.contentPlan,
        },
      ];
    case "run_finished":
      return [];
    default:
      return [];
  }
}

export type StreamPostDesignPipelineParams = {
  brief: Parameters<typeof userBriefSchema.parse>[0];
  send: (ev: AgentsV2StreamEvent) => void;
  requestId?: string;
  signal?: AbortSignal;
  debugTokens?: boolean;
  /** Skip LLM strategy when blueprint was locked in interview session. */
  skipStrategy?: boolean;
  lockedStrategy?: {
    semanticSpec: SemanticLayoutSpec;
    designBlueprint: DesignBlueprint;
    contentPlan: ContentPlan;
  };
};

export type StreamPostDesignPipelineResult = {
  requestId: string;
  contentPlan: ContentPlan;
  postDesign: Awaited<ReturnType<typeof streamBodyComposer>>["postDesign"];
  document: { html: string; css: string };
  usedFallback: boolean;
  warning?: string;
};

/**
 * Phase R2 pipeline: Agent 1 (ContentPlan) → Agent 2 (PostDesignSpec) → composed HTML/CSS.
 */
export async function streamPostDesignPipeline(
  params: StreamPostDesignPipelineParams
): Promise<StreamPostDesignPipelineResult> {
  const brief = userBriefSchema.parse(params.brief);
  const requestId = params.requestId ?? nanoid();

  let contentPlan: ContentPlan;
  let strategyUsedFallback = false;
  let strategyWarning: string | undefined;

  if (params.skipStrategy && params.lockedStrategy) {
    const { designBlueprint, semanticSpec } = params.lockedStrategy;
    contentPlan = params.lockedStrategy.contentPlan;
    strategyUsedFallback = false;
    params.send({
      type: "blueprint.complete",
      requestId,
      timestamp: eventTimestamp(),
      blueprint: designBlueprint,
    });
    params.send({
      type: "strategy.complete",
      requestId,
      timestamp: eventTimestamp(),
      spec: semanticSpec,
    });
  } else {
    const strategy = await streamStrategyPipeline({
      brief,
      requestId,
      send: params.send,
      signal: params.signal,
      debugTokens: params.debugTokens,
      emitRunFinished: false,
    });
    strategyUsedFallback = strategy.usedFallback;
    strategyWarning = strategy.warning;
    if (!strategy.contentPlan) {
      throw new Error("Strategy phase did not produce a ContentPlan.");
    }
    contentPlan = strategy.contentPlan;
  }

  params.send({
    type: "body.layout.planned",
    requestId,
    timestamp: eventTimestamp(),
    sectionCount: contentPlan.sections.length,
    bodySectionCount: contentPlan.sections.filter((s) => s.band === "body")
      .length,
  });

  const mapCtx: MapBodyComposerContext = {
    contentPlan,
    latestPostDesign: null,
  };

  const bodyResult = await streamBodyComposer({
    input: { contentPlan },
    runId: requestId,
    signal: params.signal,
    send: (ev) => {
      for (const mapped of mapBodyComposerEvent(requestId, ev, mapCtx)) {
        params.send(mapped);
      }
    },
  });

  const usedFallback = strategyUsedFallback || bodyResult.usedFallback;
  const warning = [strategyWarning, bodyResult.warning].filter(Boolean).join(" ");

  params.send({
    type: "run_finished",
    requestId,
    timestamp: eventTimestamp(),
    usedFallback,
    warning: warning || undefined,
  });

  return {
    requestId,
    contentPlan,
    postDesign: bodyResult.postDesign,
    document: bodyResult.document,
    usedFallback,
    warning: warning || undefined,
  };
}
