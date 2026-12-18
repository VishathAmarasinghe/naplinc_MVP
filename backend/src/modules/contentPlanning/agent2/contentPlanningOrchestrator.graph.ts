/**
 * LangGraph orchestrator: Document Intelligence → ingestion gate → LLM route → Strategy → LLM route → Content.
 * Routing uses small-model JSON classification (`orchestratorLLMRouter.ts`), not raw chat agents.
 */
import type { BaseMessage } from "@langchain/core/messages";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import type { BaseCheckpointSaver } from "@langchain/langgraph-checkpoint";
import prisma from "../../../shared/database/prisma";
import type {
  ContentGeneratorOutput,
  SourceNormalizeInput,
  StrategyPlannerOutput,
} from "./contracts";
import type { Agent2Deps } from "./deps";
import { createDefaultAgent2Deps } from "./llm";
import {
  invokeContentGeneratorAgent,
  createContentGeneratorAgent,
} from "./contentGenerator.agent";
import type { DocumentIntelligenceResult } from "./documentIntelligence.pipeline";
import { runDocumentIntelligencePipeline } from "./documentIntelligence.pipeline";
import {
  llmRouteAfterDocumentPhase,
  llmRouteAfterStrategyPhase,
} from "./orchestratorLLMRouter";
import type { OrchestratorIssue } from "./orchestratorIssues";
import {
  classifyDiaPipelineErrorLine,
  createDiaPhaseIssue,
  createIssue,
  issuesToLegacyErrorStrings,
} from "./orchestratorIssues";
import {
  createStrategyPlannerAgent,
  invokeStrategyPlannerAgent,
} from "./strategyPlanner.agent";

/** Matches architecture doc `AppState.userInput` + plan scoping. */
export type ContentPlanningOrchestratorInput = {
  workspaceId: string;
  planId: string;
  userInput: {
    topic: string;
    goal: string;
    audience: string;
    postCount: number;
  };
  intake: SourceNormalizeInput;
  scorerTopPercent?: number;
};

function replace<T>(): {
  reducer: (previous: T | undefined, next: T | undefined) => T | undefined;
  default: () => undefined;
} {
  return {
    reducer: (_previous, next) => next,
    default: () => undefined,
  };
}

const ContentPlanningOrchestratorAnnotation = Annotation.Root({
  workspaceId: Annotation<string>(),
  planId: Annotation<string>(),
  userInput: Annotation<ContentPlanningOrchestratorInput["userInput"]>(),
  intake: Annotation<SourceNormalizeInput>(),
  scorerTopPercent: Annotation<number | undefined>(),
  diaResult: Annotation<DocumentIntelligenceResult | undefined>(replace()),
  documentModels: Annotation<unknown[] | undefined>(replace()),
  strategy: Annotation<StrategyPlannerOutput | undefined>(replace()),
  strategyMessages: Annotation<BaseMessage[] | undefined>(replace()),
  retrievedContext: Annotation<unknown[] | undefined>(replace()),
  posts: Annotation<ContentGeneratorOutput | undefined>(replace()),
  contentMessages: Annotation<BaseMessage[] | undefined>(replace()),
  /** Completed DIA node passes (for retry caps). */
  diaPass: Annotation<number>({
    reducer: (_p, n) => n,
    default: () => 0,
  }),
  strategyPass: Annotation<number>({
    reducer: (_p, n) => n,
    default: () => 0,
  }),
  knowledgeEmbeddingCount: Annotation<number | undefined>(replace()),
  /** Set by LLM router nodes for conditional edges. */
  pendingRoute: Annotation<string | undefined>(replace()),
  routingRationale: Annotation<string | undefined>(replace()),
  routerTrace: Annotation<string[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),
  /** Structured health signals for orchestrator routing (see `orchestratorIssues.ts`). */
  issues: Annotation<OrchestratorIssue[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),
  errors: Annotation<string[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),
});

export type ContentPlanningOrchestratorState = typeof ContentPlanningOrchestratorAnnotation.State;

export type ContentPlanningOrchestratorGraphOptions = {
  maxDiaPasses?: number;
  maxStrategyPasses?: number;
};

export function buildInitialOrchestratorState(
  input: ContentPlanningOrchestratorInput
): ContentPlanningOrchestratorState {
  return {
    workspaceId: input.workspaceId,
    planId: input.planId,
    userInput: input.userInput,
    intake: input.intake,
    scorerTopPercent: input.scorerTopPercent,
    diaResult: undefined,
    documentModels: undefined,
    strategy: undefined,
    strategyMessages: undefined,
    retrievedContext: undefined,
    posts: undefined,
    contentMessages: undefined,
    diaPass: 0,
    strategyPass: 0,
    knowledgeEmbeddingCount: undefined,
    pendingRoute: undefined,
    routingRationale: undefined,
    routerTrace: [],
    issues: [],
    errors: [],
  };
}

function toolMessageType(m: BaseMessage): string {
  return typeof (m as { _getType?: () => string })._getType === "function"
    ? (m as { _getType: () => string })._getType()
    : "";
}

function toolMessageName(m: BaseMessage): string | undefined {
  const x = m as { name?: string; additional_kwargs?: { name?: string } };
  if (typeof x.name === "string" && x.name) return x.name;
  const n = x.additional_kwargs?.name;
  return typeof n === "string" ? n : undefined;
}

export function extractRetrieverSnapshotsFromMessages(messages: BaseMessage[]): unknown[] {
  const out: unknown[] = [];
  for (const m of messages) {
    if (toolMessageType(m) !== "tool") continue;
    if (toolMessageName(m) !== "retrieve_plan_knowledge") continue;
    const raw =
      typeof m.content === "string" ? m.content : JSON.stringify((m as { content: unknown }).content);
    try {
      out.push(JSON.parse(raw));
    } catch {
      out.push({ parse_error: true, preview: raw.slice(0, 400) });
    }
  }
  return out;
}

export function createContentPlanningOrchestratorGraph(
  deps?: Agent2Deps,
  graphOptions?: ContentPlanningOrchestratorGraphOptions
) {
  const d = deps ?? createDefaultAgent2Deps();
  const maxDiaPasses = graphOptions?.maxDiaPasses ?? 2;
  const maxStrategyPasses = graphOptions?.maxStrategyPasses ?? 2;

  async function documentIntelligenceNode(
    state: ContentPlanningOrchestratorState
  ): Promise<Partial<ContentPlanningOrchestratorState>> {
    const r = await runDocumentIntelligencePipeline(
      {
        workspaceId: state.workspaceId,
        planId: state.planId,
        userContext: {
          topic: state.userInput.topic,
          goal: state.userInput.goal,
          audience: state.userInput.audience,
        },
        intake: state.intake,
        scorerTopPercent: state.scorerTopPercent,
      },
      d
    );

    const documentModels = r.documents.map((doc) => ({
      doc_id: doc.client_ref,
      source_type: doc.source_type,
      global_summary: doc.globalModel?.global_summary ?? "",
      themes: doc.globalModel?.themes ?? [],
      strategic_signals: doc.globalModel?.strategic_signals ?? [],
      sections: doc.globalModel?.sections ?? [],
    }));

    const stepIssues: OrchestratorIssue[] = [];
    if (r.phase !== "complete") {
      stepIssues.push(createDiaPhaseIssue(r.phase));
    }
    for (const e of r.errors) {
      stepIssues.push(classifyDiaPipelineErrorLine(e));
    }
    const stepErrors = issuesToLegacyErrorStrings(stepIssues);

    const diaPass = (state.diaPass ?? 0) + 1;

    return {
      diaResult: r,
      documentModels,
      diaPass,
      issues: stepIssues,
      errors: stepErrors,
    };
  }

  async function ingestionReadinessNode(
    state: ContentPlanningOrchestratorState
  ): Promise<Partial<ContentPlanningOrchestratorState>> {
    const rows = await prisma.planKnowledgeChunk.findMany({
      where: { workspaceId: state.workspaceId, planId: state.planId },
      select: { embedding: true },
    });
    const n = rows.filter((c) => c.embedding != null).length;
    if (n === 0) {
      const ingIssues: OrchestratorIssue[] = [
        createIssue({
          stage: "ingestion",
          severity: "degraded",
          code: "NO_EMBEDDED_CHUNKS",
          message:
            "no embedded chunks for this plan — run knowledge ingestion before expecting retrieval-backed strategy.",
        }),
      ];
      return {
        knowledgeEmbeddingCount: n,
        issues: ingIssues,
        errors: issuesToLegacyErrorStrings(ingIssues),
      };
    }
    return {
      knowledgeEmbeddingCount: n,
    };
  }

  async function routeAfterDiaNode(
    state: ContentPlanningOrchestratorState
  ): Promise<Partial<ContentPlanningOrchestratorState>> {
    const r = await llmRouteAfterDocumentPhase(state, d, { maxDiaPasses: maxDiaPasses });
    const pending = r.next === "end" ? "__end__" : r.next;
    return {
      pendingRoute: pending,
      routingRationale: r.rationale,
      routerTrace: [`llm_route_post_dia:${pending}:${r.rationale.slice(0, 200)}`],
    };
  }

  async function strategyPlannerNode(
    state: ContentPlanningOrchestratorState
  ): Promise<Partial<ContentPlanningOrchestratorState>> {
    const agent = createStrategyPlannerAgent({
      deps: d,
      workspaceId: state.workspaceId,
      planId: state.planId,
      user: {
        goal: state.userInput.goal,
        audience: state.userInput.audience,
        topic: state.userInput.topic,
      },
      constraints: { post_count: state.userInput.postCount },
      documentModelsContext: state.documentModels,
    });

    const { strategy, messages } = await invokeStrategyPlannerAgent(agent);
    const retrievedContext = extractRetrieverSnapshotsFromMessages(messages);

    const stepIssues: OrchestratorIssue[] = [];
    if (!strategy) {
      stepIssues.push(
        createIssue({
          stage: "strategy",
          severity: "blocking",
          code: "STRATEGY_SUBMIT_MISSING",
          message: "submit_content_strategy did not produce a strategy.",
        })
      );
    }

    const strategyPass = (state.strategyPass ?? 0) + 1;

    return {
      strategy: strategy ?? undefined,
      strategyMessages: messages,
      retrievedContext,
      strategyPass,
      issues: stepIssues,
      errors: issuesToLegacyErrorStrings(stepIssues),
    };
  }

  async function routeAfterStrategyNode(
    state: ContentPlanningOrchestratorState
  ): Promise<Partial<ContentPlanningOrchestratorState>> {
    const r = await llmRouteAfterStrategyPhase(state, d, { maxStrategyPasses: maxStrategyPasses });
    const pending = r.next === "end" ? "__end__" : r.next;
    return {
      pendingRoute: pending,
      routingRationale: r.rationale,
      routerTrace: [`llm_route_post_strategy:${pending}:${r.rationale.slice(0, 200)}`],
    };
  }

  async function contentGeneratorNode(
    state: ContentPlanningOrchestratorState
  ): Promise<Partial<ContentPlanningOrchestratorState>> {
    if (!state.strategy) {
      const skipIssues: OrchestratorIssue[] = [
        createIssue({
          stage: "content",
          severity: "blocking",
          code: "CONTENT_SKIPPED_NO_STRATEGY",
          message: "skipped — strategy missing.",
        }),
      ];
      return {
        posts: undefined,
        contentMessages: undefined,
        issues: skipIssues,
        errors: issuesToLegacyErrorStrings(skipIssues),
      };
    }

    const agent = createContentGeneratorAgent({
      deps: d,
      workspaceId: state.workspaceId,
      planId: state.planId,
      strategy: state.strategy,
      user: {
        audience: state.userInput.audience,
        topic: state.userInput.topic,
      },
      retrievedContextSnapshot:
        state.retrievedContext && state.retrievedContext.length > 0
          ? state.retrievedContext
          : undefined,
    });

    const { postPlan, messages } = await invokeContentGeneratorAgent(agent);

    const stepIssues: OrchestratorIssue[] = [];
    if (!postPlan) {
      stepIssues.push(
        createIssue({
          stage: "content",
          severity: "blocking",
          code: "POST_PLAN_SUBMIT_MISSING",
          message: "submit_post_plan did not produce posts.",
        })
      );
    }

    return {
      posts: postPlan ?? undefined,
      contentMessages: messages,
      issues: stepIssues,
      errors: issuesToLegacyErrorStrings(stepIssues),
    };
  }

  const graph = new StateGraph(ContentPlanningOrchestratorAnnotation)
    .addNode("document_intelligence", documentIntelligenceNode)
    .addNode("ingestion_readiness", ingestionReadinessNode)
    .addNode("route_after_dia", routeAfterDiaNode)
    .addNode("strategy_planner", strategyPlannerNode)
    .addNode("route_after_strategy", routeAfterStrategyNode)
    .addNode("content_generator", contentGeneratorNode)
    .addEdge(START, "document_intelligence")
    .addEdge("document_intelligence", "ingestion_readiness")
    .addEdge("ingestion_readiness", "route_after_dia")
    .addConditionalEdges("route_after_dia", (state) => state.pendingRoute ?? "__end__", {
      strategy_planner: "strategy_planner",
      document_intelligence: "document_intelligence",
      __end__: END,
    })
    .addEdge("strategy_planner", "route_after_strategy")
    .addConditionalEdges("route_after_strategy", (state) => state.pendingRoute ?? "__end__", {
      content_generator: "content_generator",
      strategy_planner: "strategy_planner",
      __end__: END,
    })
    .addEdge("content_generator", END);

  return graph;
}

export type CompiledContentPlanningOrchestrator = ReturnType<
  ReturnType<typeof createContentPlanningOrchestratorGraph>["compile"]
>;

export function compileContentPlanningOrchestrator(
  deps?: Agent2Deps,
  options?: {
    checkpointer?: boolean | BaseCheckpointSaver;
    maxDiaPasses?: number;
    maxStrategyPasses?: number;
  }
) {
  const graph = createContentPlanningOrchestratorGraph(deps, {
    maxDiaPasses: options?.maxDiaPasses,
    maxStrategyPasses: options?.maxStrategyPasses,
  });
  if (options?.checkpointer !== undefined) {
    return graph.compile({ checkpointer: options.checkpointer });
  }
  return graph.compile();
}

export async function runContentPlanningOrchestrator(
  input: ContentPlanningOrchestratorInput,
  options?: {
    deps?: Agent2Deps;
    checkpointer?: boolean | BaseCheckpointSaver;
    maxDiaPasses?: number;
    maxStrategyPasses?: number;
  }
): Promise<ContentPlanningOrchestratorState> {
  const app = compileContentPlanningOrchestrator(options?.deps, {
    checkpointer: options?.checkpointer,
    maxDiaPasses: options?.maxDiaPasses,
    maxStrategyPasses: options?.maxStrategyPasses,
  });
  const initial = buildInitialOrchestratorState(input);
  const result = await app.invoke(initial);
  return result as ContentPlanningOrchestratorState;
}
