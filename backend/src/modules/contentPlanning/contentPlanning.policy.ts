import { config } from "../../shared/config";

export type PlanningStage =
  | "supervisor"
  | "clarifier"
  | "insight"
  | "strategy"
  | "planner"
  | "critic"
  | "reflection"
  | "finalizer";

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
  | "findCoverageGapsTool";

export type PlanningAgentName =
  | "clarifier"
  | "insightExtractor"
  | "strategy"
  | "planner"
  | "critic"
  | "reflection"
  | "finalizer";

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
];

export const ALL_PLANNING_AGENT_NAMES: PlanningAgentName[] = [
  "clarifier",
  "insightExtractor",
  "strategy",
  "planner",
  "critic",
  "reflection",
  "finalizer",
];

export type StagePolicy = {
  allowedTools: PlanningToolName[];
  allowedAgents: PlanningAgentName[];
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
  supervisor: {
    allowedTools: [],
    allowedAgents: ["clarifier", "insightExtractor", "strategy", "planner", "critic", "reflection", "finalizer"],
    maxToolCalls: 0,
  },
  clarifier: {
    allowedTools: ["buildEvidenceDigestTool", "queryPlanKnowledgeTool", "getDocumentByIdTool", "getChunkContextTool", "listKnowledgeSourcesTool"],
    allowedAgents: [],
    maxToolCalls: 4,
  },
  insight: {
    allowedTools: [
      "buildEvidenceDigestTool",
      "queryPlanKnowledgeTool",
      "getDocumentByIdTool",
      "getChunkContextTool",
      "summarizeSourceTool",
      "extractStructuredFactsTool",
      "listKnowledgeSourcesTool",
    ],
    allowedAgents: [],
    maxToolCalls: 6,
  },
  strategy: {
    allowedTools: [
      "buildEvidenceDigestTool",
      "queryPlanKnowledgeTool",
      "summarizeSourceTool",
      "extractStructuredFactsTool",
      "findCoverageGapsTool",
      "listKnowledgeSourcesTool",
    ],
    allowedAgents: [],
    maxToolCalls: 6,
  },
  planner: {
    allowedTools: [
      "queryPlanKnowledgeTool",
      "getChunkContextTool",
      "summarizeSourceTool",
      "extractStructuredFactsTool",
      "findCoverageGapsTool",
    ],
    allowedAgents: [],
    maxToolCalls: 5,
  },
  critic: {
    allowedTools: ["queryPlanKnowledgeTool", "getChunkContextTool", "findCoverageGapsTool"],
    allowedAgents: [],
    maxToolCalls: 4,
  },
  reflection: {
    allowedTools: ["scorePlanQualityTool", "findCoverageGapsTool", "listKnowledgeSourcesTool"],
    allowedAgents: [],
    maxToolCalls: 3,
  },
  finalizer: {
    allowedTools: [
      "enforceUniquenessTool",
      "enforceCitationCoverageTool",
      "scorePlanQualityTool",
      "queryPlanKnowledgeTool",
      "findCoverageGapsTool",
    ],
    allowedAgents: [],
    maxToolCalls: 3,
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
  agentName?: string;
}) {
  const stagePolicy = params.policy.stagePolicies[params.stage];
  if (!stagePolicy) {
    throw new Error(`Missing stage policy: ${params.stage}`);
  }
  if (params.toolName && !stagePolicy.allowedTools.includes(params.toolName as PlanningToolName)) {
    throw new Error(`Tool not allowed for stage ${params.stage}: ${params.toolName}`);
  }
  if (params.agentName && !stagePolicy.allowedAgents.includes(params.agentName as PlanningAgentName)) {
    throw new Error(`Agent not allowed for stage ${params.stage}: ${params.agentName}`);
  }
}
