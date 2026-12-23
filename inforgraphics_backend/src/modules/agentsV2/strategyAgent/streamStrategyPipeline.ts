import { nanoid } from "../../../lib/nanoid";
import { hasLlm } from "../../../lib/llm";
import type { AgentsV2StreamEvent } from "../shared/events/pipeline.events";
import { eventTimestamp } from "../shared/events/pipeline.events";
import { userBriefSchema } from "../shared/contracts/userBrief.schema";
import { intentRouterNode } from "../intentRouter/intentRouter.node";
import { strategyAgentNode } from "./nodes/strategyAgent.node";
import { validateBlueprintNode } from "./nodes/validateBlueprint.node";
import { validateSpecNode } from "./nodes/validateSpec.node";
import { fallbackSpecNode } from "./nodes/fallbackSpec.node";
import {
  createInitialPipelineState,
  type RunStrategyPipelineResult,
} from "./runStrategyPipeline";
import type { PipelineStateType } from "../shared/state/pipelineState";
import {
  createStrategyToolContext,
  type StrategyStreamEmitPayload,
} from "./strategyToolContext";
import { createArtifactRecorder } from "../shared/observability/artifactRecorder";

export type StreamStrategyPipelineParams = {
  brief: Parameters<typeof userBriefSchema.parse>[0];
  send: (ev: AgentsV2StreamEvent) => void;
  requestId?: string;
  signal?: AbortSignal;
  debugTokens?: boolean;
  emitRunFinished?: boolean;
};

function forwardStrategyEmit(
  requestId: string,
  send: (ev: AgentsV2StreamEvent) => void
) {
  return (partial: StrategyStreamEmitPayload) => {
    send({
      ...partial,
      requestId,
      timestamp: eventTimestamp(),
    } as AgentsV2StreamEvent);
  };
}

export async function streamStrategyPipeline(
  params: StreamStrategyPipelineParams
): Promise<RunStrategyPipelineResult> {
  const brief = userBriefSchema.parse(params.brief);
  const requestId = params.requestId ?? nanoid();
  const artifacts = createArtifactRecorder();

  artifacts.writeJson(requestId, "brief", brief);

  params.send({
    type: "run_started",
    requestId,
    timestamp: eventTimestamp(),
    topic: brief.topic,
  });

  let state: PipelineStateType = createInitialPipelineState(brief, requestId);
  state = {
    ...state,
    userBrief: {
      topic: brief.topic.trim(),
      audience: brief.audience?.trim(),
      tone: brief.tone?.trim(),
      bullets: brief.bullets?.map((b) => b.trim()).filter(Boolean),
      canvasPreset: brief.canvasPreset,
    },
    completedSteps: ["normalizeBrief"],
  };

  const routeUpdate = await intentRouterNode(state);
  state = { ...state, ...routeUpdate };
  if (state.intentRoute) {
    params.send({
      type: "intent.routed",
      requestId,
      timestamp: eventTimestamp(),
      route: state.intentRoute,
    });
  }
  artifacts.writeJson(requestId, "intentRoute", state.intentRoute);

  const toolContext = createStrategyToolContext({
    requestId,
    userBrief: state.userBrief,
    intentRoute: state.intentRoute,
    emit: forwardStrategyEmit(requestId, params.send),
  });

  const strategyUpdate = await strategyAgentNode(state, {
    configurable: { toolContext },
  });
  state = { ...state, ...strategyUpdate };

  if (state.designBlueprint) {
    artifacts.writeJson(requestId, "designBlueprint", state.designBlueprint);
  }
  if (state.semanticSpec) {
    artifacts.writeJson(requestId, "semanticSpec", state.semanticSpec);
  }

  const blueprintValidate = await validateBlueprintNode(state);
  state = { ...state, ...blueprintValidate };

  const validateUpdate = await validateSpecNode(state);
  state = { ...state, ...validateUpdate };

  if (!state.semanticSpec) {
    const fallbackUpdate = await fallbackSpecNode(state);
    state = { ...state, ...fallbackUpdate };
    if (state.designBlueprint) {
      params.send({
        type: "blueprint.complete",
        requestId,
        timestamp: eventTimestamp(),
        blueprint: state.designBlueprint,
      });
    }
    if (state.semanticSpec) {
      params.send({
        type: "strategy.complete",
        requestId,
        timestamp: eventTimestamp(),
        spec: state.semanticSpec,
      });
    }
    if (state.contentPlan) {
      const sections = state.contentPlan.sections;
      params.send({
        type: "content.planned",
        requestId,
        timestamp: eventTimestamp(),
        sectionCount: sections.length,
        bodySectionCount: sections.filter((s) => s.band === "body").length,
        bands: {
          header: sections.filter((s) => s.band === "header").length,
          body: sections.filter((s) => s.band === "body").length,
          footer: sections.filter((s) => s.band === "footer").length,
        },
      });
    }
  }

  artifacts.writeJson(requestId, "designBlueprint", state.designBlueprint);
  artifacts.writeJson(requestId, "semanticSpec", state.semanticSpec);
  artifacts.writeJson(requestId, "contentPlan", state.contentPlan);
  artifacts.writeJson(requestId, "runSummary", {
    requestId,
    topic: brief.topic,
    usedFallback: state.usedFallback || !hasLlm(),
    completedSteps: state.completedSteps,
    error: state.error,
  });

  let warning: string | undefined = state.error ?? undefined;
  if (!hasLlm()) {
    warning = "OPENAI_API_KEY not configured; used deterministic fallback.";
  } else if (state.usedFallback) {
    warning = warning ?? "Used fallback design blueprint.";
  }

  if (params.emitRunFinished !== false) {
    params.send({
      type: "run_finished",
      requestId,
      timestamp: eventTimestamp(),
      usedFallback: state.usedFallback || !hasLlm(),
      warning,
    });
  }

  if (!state.semanticSpec) {
    artifacts.writeJson(requestId, "error", {
      message: state.error ?? "Pipeline did not produce a semantic spec.",
    });
    throw new Error(state.error ?? "Pipeline did not produce a semantic spec.");
  }

  return {
    requestId,
    spec: state.semanticSpec,
    contentPlan: state.contentPlan ?? undefined,
    usedFallback: state.usedFallback || !hasLlm(),
    warning,
  };
}
