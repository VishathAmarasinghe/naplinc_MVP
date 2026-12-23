import { HumanMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import { env } from "../../../../config/env";
import { hasLlm } from "../../../../lib/llm";
import type { PipelineGraphConfig, PipelineStateType } from "../../shared/state/pipelineState";
import { createStrategyAgent } from "../agent/createStrategyAgent";
import {
  createStrategyToolContext,
  type StrategyToolContext,
} from "../strategyToolContext";
import { agentsV2RunConfig } from "../../../../shared/observability/langsmithRunConfig";
import { buildFallbackDesignBlueprint } from "../fallback/buildFallbackDesignBlueprint";
import { blueprintToSemanticSpec } from "../services/blueprintToSemanticSpec";
import { createArtifactRecorder } from "../../shared/observability/artifactRecorder";

const STRATEGY_TASK =
  "Produce the Design Blueprint for this brief. Call emit_blueprint_section_draft per section, then finalize_design_blueprint. No HTML, templates, or layout coordinates.";

export type StrategyAgentNodeResult = Partial<PipelineStateType> & {
  toolContext?: StrategyToolContext;
};

function applyDeterministicFallback(
  state: PipelineStateType,
  route: NonNullable<PipelineStateType["intentRoute"]>,
  toolContext?: StrategyToolContext
): StrategyAgentNodeResult {
  const designBlueprint = buildFallbackDesignBlueprint(state.userBrief, route);
  const semanticSpec = blueprintToSemanticSpec(designBlueprint, {
    intentRoute: route,
    brief: state.userBrief,
  });

  const artifacts = createArtifactRecorder();
  artifacts.writeJson(state.requestId, "designBlueprint", designBlueprint);

  toolContext?.emit({ type: "blueprint.complete", blueprint: designBlueprint });
  toolContext?.emit({ type: "strategy.complete", spec: semanticSpec });

  return {
    designBlueprint,
    semanticSpec,
    usedFallback: true,
    completedSteps: [...state.completedSteps, "strategyAgent:fallback"],
    toolContext,
  };
}

export async function strategyAgentNode(
  state: PipelineStateType,
  config?: { configurable?: PipelineGraphConfig }
): Promise<StrategyAgentNodeResult> {
  const route = state.intentRoute;
  if (!route) {
    return {
      error: "Intent route missing before strategy agent.",
      completedSteps: [...state.completedSteps, "strategyAgent:skipped"],
    };
  }

  let toolContext =
    config?.configurable?.toolContext ??
    createStrategyToolContext({
      requestId: state.requestId,
      userBrief: state.userBrief,
      intentRoute: route,
      emit: () => {},
    });

  toolContext = {
    ...toolContext,
    intentRoute: route,
    userBrief: state.userBrief,
  };

  if (!hasLlm()) {
    return applyDeterministicFallback(state, route, toolContext);
  }

  try {
    const bundle = createStrategyAgent({
      brief: state.userBrief,
      intentRoute: route,
      toolContext,
    });

    const result = await bundle.agent.invoke(
      {
        messages: [new HumanMessage(`${STRATEGY_TASK}\n\n${bundle.userMessage}`)],
      },
      agentsV2RunConfig({
        requestId: state.requestId,
        runName: `agents-v2-strategy-${state.requestId}`,
        agent: "strategy",
        topic: state.userBrief.topic,
        signal: undefined,
        recursionLimit: env.CONTENT_STRATEGIST_RECURSION_LIMIT,
      })
    );

    const messages = (result as { messages?: BaseMessage[] }).messages ?? [];

    if (toolContext.finalizedBlueprint && toolContext.finalizedSpec) {
      const artifacts = createArtifactRecorder();
      artifacts.writeJson(
        state.requestId,
        "designBlueprint",
        toolContext.finalizedBlueprint
      );

      return {
        messages,
        designBlueprint: toolContext.finalizedBlueprint,
        semanticSpec: toolContext.finalizedSpec,
        draftBlueprintSections: toolContext.draftBlueprintSections,
        completedSteps: [...state.completedSteps, "strategyAgent"],
        toolContext,
      };
    }

    return {
      messages,
      error:
        state.error ??
        "Strategy agent did not finalize a design blueprint.",
      draftBlueprintSections: toolContext.draftBlueprintSections,
      completedSteps: [...state.completedSteps, "strategyAgent:incomplete"],
      toolContext,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Strategy agent invocation failed";
    return {
      error: message,
      completedSteps: [...state.completedSteps, "strategyAgent:error"],
      toolContext,
    };
  }
}

export function getToolContextFromConfig(
  config?: { configurable?: PipelineGraphConfig }
): StrategyToolContext | undefined {
  return config?.configurable?.toolContext;
}
