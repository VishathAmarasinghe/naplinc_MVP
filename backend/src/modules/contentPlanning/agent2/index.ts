/**
 * Agent2 — spec-aligned tools (docs/CONTENT_PLANNING_TOOLS_IMPLEMENTATION_SPEC.md).
 * Each tool lives in ./tools/*.tool.ts with an execute* function for isolated testing.
 */

export type * from "./contracts";
export type { Agent2Deps, Agent2Llm } from "./deps";

export { executeSourceNormalize } from "./tools/sourceNormalize.tool";
export { executeDocumentLoader } from "./tools/documentLoader.tool";
export { executeStructureExtractor } from "./tools/structureExtractor.tool";
export { executeSemanticChunker } from "./tools/semanticChunker.tool";
export { executeChunkScorer } from "./tools/chunkScorer.tool";
export { executeChunkEmbeddingWriter } from "./tools/chunkEmbeddingWriter.tool";
export { executeChunkSummarizer } from "./tools/chunkSummarizer.tool";
export { executeSectionAggregator } from "./tools/sectionAggregator.tool";
export { executeGlobalSynthesizer } from "./tools/globalSynthesizer.tool";
export { executeKnowledgeRetriever } from "./tools/knowledgeRetriever.tool";
export { executeDocumentOverview } from "./tools/documentOverview.tool";
export { executeDeepReader } from "./tools/deepReader.tool";
export { executeFormatDecision } from "./tools/formatDecision.tool";

export {
  createDefaultAgent2Deps,
  Agent2OpenAINotConfiguredError,
  agent2SummaryModel,
  agent2LargeModel,
  parseModelJson,
} from "./llm";

export { persistChunkSummary, persistDocumentModelJson } from "./persistence";

export {
  runDocumentIntelligencePipeline,
  type DocumentIntelligenceInput,
  type DocumentIntelligenceResult,
  type DiaPipelineDocument,
} from "./documentIntelligence.pipeline";

export { createDocumentIntelligenceAgent } from "./documentIntelligence.agent";

export {
  createDocumentIntelligenceRunTool,
  createDocumentIntelligenceToolset,
} from "./documentIntelligence.tools";

export {
  createStrategyPlannerAgent,
  invokeStrategyPlannerAgent,
  extractStrategyFromMessages,
  tryParseStrategyFromAssistantText,
  submitContentStrategySchema,
} from "./strategyPlanner.agent";
export type {
  CreateStrategyPlannerAgentParams,
  StrategyPlannerAgent,
  InvokeStrategyPlannerOptions,
  InvokeStrategyPlannerResult,
} from "./strategyPlanner.agent";

export {
  LINKEDIN_POST_FORMAT_TYPES,
  linkedInPostFormatTypeSchema,
} from "./postPlan.schema";
export {
  createContentGeneratorAgent,
  invokeContentGeneratorAgent,
  extractPostPlanFromMessages,
  tryParsePostPlanFromAssistantText,
  submitPostPlanSchema,
  postItemSchema,
} from "./contentGenerator.agent";
export type {
  CreateContentGeneratorAgentParams,
  ContentGeneratorAgent,
  InvokeContentGeneratorOptions,
  InvokeContentGeneratorResult,
} from "./contentGenerator.agent";

export {
  createContentPlanningOrchestratorGraph,
  compileContentPlanningOrchestrator,
  runContentPlanningOrchestrator,
  buildInitialOrchestratorState,
  extractRetrieverSnapshotsFromMessages,
} from "./contentPlanningOrchestrator.graph";
export type {
  ContentPlanningOrchestratorInput,
  ContentPlanningOrchestratorState,
  ContentPlanningOrchestratorGraphOptions,
  CompiledContentPlanningOrchestrator,
} from "./contentPlanningOrchestrator.graph";

export { persistAgent2OrchestratorRun } from "./orchestratorPersistence";

export {
  llmRouteAfterDocumentPhase,
  llmRouteAfterStrategyPhase,
  ORCHESTRATOR_ROUTE_SCHEMA_HINT,
} from "./orchestratorLLMRouter";
export type {
  OrchestratorLlmRouteResult,
  OrchestratorRouteNext,
  OrchestratorRouterStateSlice,
} from "./orchestratorLLMRouter";

export type {
  OrchestratorIssue,
  OrchestratorIssueSeverity,
  OrchestratorIssueStage,
  OrchestratorRouterDigest,
  OrchestratorDocumentPhaseDigest,
} from "./orchestratorIssues";
export {
  blockingForPostStrategyRouter,
  buildPostStrategyRouterDigest,
  createIssue,
  issueToLegacyErrorString,
} from "./orchestratorIssues";
