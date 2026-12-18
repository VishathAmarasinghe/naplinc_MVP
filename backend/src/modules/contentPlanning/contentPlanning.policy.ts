import { config } from "../../shared/config";

export type PlanningStage =
  | "planner_orchestrator"
  | "finalizer_guard";

export type PlanningToolName =
  | "buildEvidenceDigestTool"
  | "enforceUniquenessTool"
  | "enforceCitationCoverageTool"
  | "scorePlanQualityTool"
  | "queryPlanKnowledgeTool"
  | "getDocumentByIdTool"
  | "getChunkContextTool"
  | "summarizeSourceTool"
  | "extractStructuredFactsTool"
  | "listKnowledgeSourcesTool"
  | "findCoverageGapsTool"
  | "getIntakeNotesTool"
  | "readDocumentTool"
  | "readDocumentSectionsTool"
  | "getDocumentStatsTool"
  | "listDocumentPagesTool"
  | "finalizePlanFallbackTool";

export const ALL_PLANNING_TOOL_NAMES: PlanningToolName[] = [
  "buildEvidenceDigestTool",
  "enforceUniquenessTool",
  "enforceCitationCoverageTool",
  "scorePlanQualityTool",
  "queryPlanKnowledgeTool",
  "getDocumentByIdTool",
  "getChunkContextTool",
  "summarizeSourceTool",
  "extractStructuredFactsTool",
  "listKnowledgeSourcesTool",
  "findCoverageGapsTool",
  "getIntakeNotesTool",
  "readDocumentTool",
  "readDocumentSectionsTool",
  "getDocumentStatsTool",
  "listDocumentPagesTool",
  "finalizePlanFallbackTool",
];

export type StagePolicy = {
  allowedTools: PlanningToolName[];
  maxToolCalls: number;
};

export type ResolvedExecutionPolicy = {
  workspaceId: string;
  planId: string;
  maxLoopIterations: number;
  maxCumulativeToolCalls: number;
  maxCumulativeLlmCalls: number;
  maxCumulativeTokens: number;
  stagePolicies: Record<PlanningStage, StagePolicy>;
};

const DEFAULT_STAGE_POLICY: Record<PlanningStage, StagePolicy> = {
  planner_orchestrator: {
    allowedTools: [
      "buildEvidenceDigestTool",
      "queryPlanKnowledgeTool",
      "getDocumentByIdTool",
      "getChunkContextTool",
      "summarizeSourceTool",
      "extractStructuredFactsTool",
      "listKnowledgeSourcesTool",
      "findCoverageGapsTool",
      "scorePlanQualityTool",
      "enforceUniquenessTool",
      "enforceCitationCoverageTool",
      "getIntakeNotesTool",
      "readDocumentTool",
      "readDocumentSectionsTool",
      "getDocumentStatsTool",
      "listDocumentPagesTool",
      "finalizePlanFallbackTool",
    ],
    maxToolCalls: 24,
  },
  finalizer_guard: {
    allowedTools: [
      "enforceUniquenessTool",
      "enforceCitationCoverageTool",
      "scorePlanQualityTool",
    ],
    maxToolCalls: 6,
  },
};

export function resolveExecutionPolicy(input: { workspaceId: string; planId: string }): ResolvedExecutionPolicy {
  return {
    workspaceId: input.workspaceId,
    planId: input.planId,
    maxLoopIterations: Math.max(6, Number(process.env.CONTENT_PLAN_MAX_LOOP_ITERATIONS) || 16),
    maxCumulativeToolCalls: Math.max(8, Number(process.env.CONTENT_PLAN_MAX_TOOL_CALLS) || 40),
    maxCumulativeLlmCalls: Math.max(6, Number(process.env.CONTENT_PLAN_MAX_LLM_CALLS) || 40),
    maxCumulativeTokens: Math.max(
      50_000,
      Number(process.env.CONTENT_PLAN_MAX_RUNTIME_TOKENS) || config.contentPlanning.maxEmbeddingTokensPerRun
    ),
    stagePolicies: DEFAULT_STAGE_POLICY,
  };
}

export function assertActionAllowed(params: {
  policy: ResolvedExecutionPolicy;
  stage: PlanningStage;
  toolName?: string;
}) {
  const stagePolicy = params.policy.stagePolicies[params.stage];
  if (!stagePolicy) {
    throw new Error(`Missing stage policy: ${params.stage}`);
  }
  if (params.toolName && !stagePolicy.allowedTools.includes(params.toolName as PlanningToolName)) {
    throw new Error(`Tool not allowed for stage ${params.stage}: ${params.toolName}`);
  }
}
