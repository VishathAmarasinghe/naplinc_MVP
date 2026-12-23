import { nanoid } from "../../../lib/nanoid";
import { hasLlm } from "../../../lib/llm";
import { env } from "../../../config/env";
import { userBriefSchema } from "../shared/contracts/userBrief.schema";
import type { SemanticLayoutSpec } from "../shared/contracts/semanticLayoutSpec.schema";
import type { SpatialBlueprint } from "../layoutPlanner/schemas/spatialBlueprint.schema";
import type { UserBrief } from "../shared/contracts/userBrief.schema";
import { compiledPipelineGraph } from "../pipeline/compileGraph";
import type { PipelineStateType } from "../shared/state/pipelineState";
import {
  createStrategyToolContext,
  type StrategyToolContext,
} from "../strategyAgent/strategyToolContext";
import { eventTimestamp } from "../shared/events/pipeline.events";
import { agentsV2RunConfig } from "../../../shared/observability/langsmithRunConfig";
import { createArtifactRecorder } from "../shared/observability/artifactRecorder";

export type RunStrategyPipelineOptions = {
  requestId?: string;
  signal?: AbortSignal;
  toolContext?: StrategyToolContext;
};

import type { LayoutDocument } from "../../agents/layoutCompiler/types";
import type { ValidationResult } from "../validatorEngine";

import type { ContentPlan } from "../../agents/contentStrategist/schemas/contentPlan.schema";

export type RunStrategyPipelineResult = {
  requestId: string;
  spec: SemanticLayoutSpec;
  contentPlan?: ContentPlan;
  layoutPlan?: SpatialBlueprint | null;
  layout?: LayoutDocument | null;
  completedParts?: string[];
  sectionErrors?: Record<string, string>;
  validation?: ValidationResult | null;
  usedFallback: boolean;
  warning?: string;
};

export async function runStrategyPipeline(
  input: UserBrief,
  options?: RunStrategyPipelineOptions
): Promise<RunStrategyPipelineResult> {
  const brief = userBriefSchema.parse(input);
  const requestId = options?.requestId ?? nanoid();
  const artifacts = createArtifactRecorder();

  const toolContext =
    options?.toolContext ??
    createStrategyToolContext({
      requestId,
      userBrief: brief,
      emit: () => {},
    });

  artifacts.writeJson(requestId, "brief", brief);

  const initialState = {
    requestId,
    userBrief: brief,
    intentRoute: null,
    contentPlan: null,
    designBlueprint: null,
    semanticSpec: null,
    draftBlueprintSections: {},
    draftSections: {},
    messages: [],
    completedSteps: [] as string[],
    error: null,
    usedFallback: false,
    layoutPlan: null,
    layout: null,
    compileJobs: [],
    pendingPatches: [],
    sectionErrors: {},
    completedParts: [] as string[],
    validation: null,
  };

  const runConfig = agentsV2RunConfig({
    requestId,
    runName: `agents-v2-pipeline-${requestId}`,
    agent: "pipeline",
    topic: brief.topic,
    signal: options?.signal,
    recursionLimit:
      env.CONTENT_STRATEGIST_RECURSION_LIMIT +
      env.LAYOUT_PLANNER_RECURSION_LIMIT +
      12,
  });

  const result = await compiledPipelineGraph.invoke(initialState, {
    ...runConfig,
    configurable: {
      ...(runConfig.configurable as Record<string, unknown>),
      toolContext,
    },
  });

  artifacts.writeJson(requestId, "intentRoute", result.intentRoute);
  artifacts.writeJson(requestId, "contentPlan", result.contentPlan);
  artifacts.writeJson(requestId, "designBlueprint", result.designBlueprint);
  artifacts.writeJson(requestId, "semanticSpec", result.semanticSpec);
  artifacts.writeJson(requestId, "layoutPlan", result.layoutPlan);
  artifacts.writeJson(requestId, "layoutDocument", result.layout);
  artifacts.writeJson(requestId, "validation", result.validation);
  artifacts.writeJson(requestId, "runSummary", {
    requestId,
    topic: brief.topic,
    usedFallback: result.usedFallback || !hasLlm(),
    completedSteps: result.completedSteps,
    completedParts: result.completedParts,
    sectionErrors: result.sectionErrors,
    error: result.error,
  });

  const spec = result.semanticSpec;
  if (!spec) {
    artifacts.writeJson(requestId, "error", {
      message: result.error ?? "Pipeline did not produce a semantic spec.",
    });
    throw new Error(result.error ?? "Pipeline did not produce a semantic spec.");
  }

  let warning: string | undefined;
  if (result.error) warning = result.error;
  if (!hasLlm()) {
    warning = "OPENAI_API_KEY not configured; used deterministic fallback.";
  } else if (result.usedFallback) {
    warning = warning ?? "Used fallback semantic spec.";
  }

  return {
    requestId,
    spec,
    contentPlan: result.contentPlan ?? undefined,
    layoutPlan: result.layoutPlan ?? null,
    layout: (result.layout as LayoutDocument | null) ?? null,
    completedParts: result.completedParts,
    sectionErrors: result.sectionErrors,
    validation: (result.validation as ValidationResult | null) ?? null,
    usedFallback: result.usedFallback || !hasLlm(),
    warning,
  };
}

export function createInitialPipelineState(
  brief: UserBrief,
  requestId: string
): PipelineStateType {
  return {
    requestId,
    userBrief: brief,
    intentRoute: null,
    contentPlan: null,
    designBlueprint: null,
    semanticSpec: null,
    draftBlueprintSections: {},
    draftSections: {},
    messages: [],
    completedSteps: [],
    error: null,
    usedFallback: false,
    layoutPlan: null,
    layout: null,
    compileJobs: [],
    pendingPatches: [],
    sectionErrors: {},
    completedParts: [],
    validation: null,
  };
}

export { eventTimestamp };
