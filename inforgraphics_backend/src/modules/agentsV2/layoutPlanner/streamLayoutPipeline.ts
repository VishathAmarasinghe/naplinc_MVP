import { z } from "zod";
import { nanoid } from "../../../lib/nanoid";
import { hasLlm } from "../../../lib/llm";
import type { AgentsV2StreamEvent } from "../shared/events/pipeline.events";
import { eventTimestamp } from "../shared/events/pipeline.events";
import { userBriefSchema } from "../shared/contracts/userBrief.schema";
import { intentRouteSchema } from "../shared/contracts/intentRoute.schema";
import { semanticLayoutSpecSchema } from "../shared/contracts/semanticLayoutSpec.schema";
import { routeBrief } from "../intentRouter/briefRouter";
import { runSpatialReasoningEngine } from "./agent/runSpatialReasoningEngine";
import { processLayoutPlannerInput } from "./input/inputProcessor";
import { generateSpatialBlueprint } from "./lib/blueprintGenerator";
import { runStrategyPipeline } from "../strategyAgent/runStrategyPipeline";
import type { SpatialBlueprint } from "./schemas/spatialBlueprint.schema";

const layoutPlanRequestSchema = z.object({
  spec: semanticLayoutSpecSchema,
  intentRoute: intentRouteSchema.optional(),
});

export type PlanLayoutResult = {
  requestId: string;
  blueprint: SpatialBlueprint;
  usedLlmFallback: boolean;
};

export async function planLayoutFromRequest(
  body: z.infer<typeof layoutPlanRequestSchema>,
  options?: {
    requestId?: string;
    signal?: AbortSignal;
    send?: (ev: AgentsV2StreamEvent) => void;
  }
): Promise<PlanLayoutResult> {
  const parsed = layoutPlanRequestSchema.parse(body);
  const requestId = options?.requestId ?? nanoid();
  const send = options?.send;
  const route =
    parsed.intentRoute ??
    routeBrief({
      topic: parsed.spec.memorySentence,
      canvasPreset: parsed.spec.meta.canvasPreset,
    });

  const emitLayout = (partial: AgentsV2StreamEvent) => {
    if (!send) return;
    send({
      ...partial,
      requestId,
      timestamp: eventTimestamp(),
    });
  };

  const llmDraft = await runSpatialReasoningEngine({
    requestId,
    semanticSpec: parsed.spec,
    intentRoute: route,
    emit: (ev) => {
      if (ev.type === "layout.zone.draft") {
        emitLayout({
          type: "layout.zone.draft",
          requestId,
          timestamp: eventTimestamp(),
          sectionId: ev.sectionId,
          zone: ev.zone,
        });
      }
    },
    signal: options?.signal,
  });

  const input = processLayoutPlannerInput(parsed.spec, route);
  const blueprint = generateSpatialBlueprint(input, {
    llmDraft,
    plannedBy: llmDraft ? "llm" : "deterministic_fallback",
  });

  if (!llmDraft) {
    for (const zone of blueprint.zones) {
      emitLayout({
        type: "layout.zone.draft",
        requestId,
        timestamp: eventTimestamp(),
        sectionId: zone.sectionId,
        zone: zone as unknown as Record<string, unknown>,
      });
    }
  }

  emitLayout({
    type: "layout.plan.ready",
    requestId,
    timestamp: eventTimestamp(),
    blueprint,
  });

  return {
    requestId,
    blueprint,
    usedLlmFallback: !llmDraft || !hasLlm(),
  };
}

export { layoutPlanRequestSchema };

export async function runPipelinePlanFromBrief(
  brief: z.infer<typeof userBriefSchema>,
  options?: { requestId?: string; signal?: AbortSignal }
) {
  const strategy = await runStrategyPipeline(brief, {
    requestId: options?.requestId,
    signal: options?.signal,
  });

  const route = routeBrief(brief);
  if (strategy.layoutPlan) {
    return {
      requestId: strategy.requestId,
      spec: strategy.spec,
      blueprint: strategy.layoutPlan,
      usedFallback: strategy.usedFallback,
      usedLlmFallback: strategy.layoutPlan.meta.plannedBy === "deterministic_fallback",
      warning: strategy.warning,
    };
  }

  const plan = await planLayoutFromRequest(
    { spec: strategy.spec, intentRoute: route },
    { requestId: strategy.requestId, signal: options?.signal }
  );

  return {
    requestId: strategy.requestId,
    spec: strategy.spec,
    blueprint: plan.blueprint,
    usedFallback: strategy.usedFallback,
    usedLlmFallback: plan.usedLlmFallback,
    warning: strategy.warning,
  };
}

export type StreamLayoutPipelineParams = {
  brief: z.infer<typeof userBriefSchema>;
  send: (ev: AgentsV2StreamEvent) => void;
  requestId?: string;
  signal?: AbortSignal;
  debugTokens?: boolean;
  emitRunFinished?: boolean;
};

export async function streamLayoutPipeline(params: StreamLayoutPipelineParams) {
  const brief = userBriefSchema.parse(params.brief);
  const requestId = params.requestId ?? nanoid();

  const { streamStrategyPipeline } = await import(
    "../strategyAgent/streamStrategyPipeline"
  );

  const strategyResult = await streamStrategyPipeline({
    brief,
    requestId,
    send: params.send,
    signal: params.signal,
    debugTokens: params.debugTokens,
    emitRunFinished: false,
  });

  const route = routeBrief(brief);
  const plan = await planLayoutFromRequest(
    { spec: strategyResult.spec, intentRoute: route },
    { requestId, signal: params.signal, send: params.send }
  );

  if (params.emitRunFinished !== false) {
    params.send({
      type: "run_finished",
      requestId,
      timestamp: eventTimestamp(),
      usedFallback: strategyResult.usedFallback || plan.usedLlmFallback,
      warning: strategyResult.warning,
    });
  }

  return {
    requestId,
    spec: strategyResult.spec,
    blueprint: plan.blueprint,
    usedFallback: strategyResult.usedFallback,
    usedLlmFallback: plan.usedLlmFallback,
    warning: strategyResult.warning,
  };
}
