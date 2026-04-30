import { START, END, Annotation, StateGraph } from "@langchain/langgraph";
import { ChatOpenAI } from "@langchain/openai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { config } from "../../shared/config";
import {
  buildEvidenceDigestTool,
  createCorePlanningToolRegistry,
  enforceCitationCoverageTool,
  enforceUniquenessTool,
  scorePlanQualityTool,
} from "./contentPlanning.tools";
import { createKnowledgeToolRegistry } from "./contentPlanning.knowledgeTools";
import { executeGuardedTool, assertGuardedAgentAllowed } from "./contentPlanning.executor";
import {
  ALL_PLANNING_AGENT_NAMES,
  ALL_PLANNING_TOOL_NAMES,
  resolveExecutionPolicy,
  type PlanningAgentName,
  type PlanningStage,
  type PlanningToolName,
  type ResolvedExecutionPolicy,
} from "./contentPlanning.policy";
import {
  CLARIFIER_SYSTEM_PROMPT,
  CRITIC_SYSTEM_PROMPT,
  INSIGHT_SYSTEM_PROMPT,
  PLANNER_SYSTEM_PROMPT,
  REFLECTION_SYSTEM_PROMPT,
  STRATEGY_SYSTEM_PROMPT,
  SUPERVISOR_SYSTEM_PROMPT,
} from "./contentPlanning.prompts";

export type RetrievalEvidence = {
  chunkId: string;
  documentId: string;
  score: number;
  sourceLabel: string | null;
  sourceType: string | null;
  textPreview: string;
};

export type StrategyOutput = {
  contentPillars: string[];
  cadenceRationale: string;
  audienceIntentMap: string[];
  risks: string[];
  opportunities: string[];
};

export type PlanItemDraft = {
  sequence: number;
  title: string;
  type: "TEXT" | "CAROUSEL" | "QUESTION";
  description: string;
  rationale: string;
  citationChunkIds: string[];
};

export type CriticOutput = {
  summary: string;
  revisedItems: PlanItemDraft[];
};

type PlanningGraphResult = {
  strategy: StrategyOutput;
  draftedItems: PlanItemDraft[];
  critic: CriticOutput;
  finalItems: PlanItemDraft[];
};

export type SupervisorDecision = {
  nextAction: "TOOL_CALL" | "AGENT_CALL" | "FINALIZE";
  targetName: string;
  args: Record<string, unknown>;
  reason: string;
  decisionIntent: string;
  decisionChecklist: {
    evidenceSufficient: boolean;
    citationCoverageSufficient: boolean;
    qualityGatePass: boolean;
    policySafe: boolean;
  };
  reasoningState: {
    goalProgress: string;
    knowns: string[];
    unknowns: string[];
    hypotheses: string[];
    confidence: "high" | "medium" | "low";
  };
};

export type AutonomousPlanningResult = PlanningGraphResult & {
  supervisorTrace: SupervisorDecision[];
  policy: ResolvedExecutionPolicy;
  reflection: {
    qualityScore: number;
    qualityNotes: string[];
    nextRecommendation: string;
  } | null;
};

function toStringArray(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((x) => typeof x === "string")
    .map((x) => (x as string).trim())
    .filter(Boolean)
    .slice(0, max);
}

function coerceStrategy(raw: unknown): StrategyOutput {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid strategy output");
  }
  const o = raw as Record<string, unknown>;
  return {
    contentPillars: toStringArray(o.contentPillars, 6),
    cadenceRationale:
      typeof o.cadenceRationale === "string" ? o.cadenceRationale.trim() : "",
    audienceIntentMap: toStringArray(o.audienceIntentMap, 6),
    risks: toStringArray(o.risks, 6),
    opportunities: toStringArray(o.opportunities, 6),
  };
}

function normalizeType(value: unknown): "TEXT" | "CAROUSEL" | "QUESTION" {
  const v = typeof value === "string" ? value.toUpperCase() : "TEXT";
  if (v === "CAROUSEL" || v === "QUESTION") return v;
  return "TEXT";
}

function coercePlanItems(raw: unknown, targetCount: number): PlanItemDraft[] {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid planner output");
  }
  const items = (raw as Record<string, unknown>).items;
  if (!Array.isArray(items)) {
    throw new Error("Planner output missing items");
  }
  const coerced = items
    .slice(0, targetCount)
    .map((x, idx) => {
      const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
      return {
        sequence: idx + 1,
        title: typeof o.title === "string" ? o.title.trim() : `Post ${idx + 1}`,
        type: normalizeType(o.type),
        description:
          typeof o.description === "string" ? o.description.trim() : "",
        rationale: typeof o.rationale === "string" ? o.rationale.trim() : "",
        citationChunkIds: toStringArray(o.citationChunkIds, 12),
      } as PlanItemDraft;
    })
    .filter((x) => x.title && x.description);

  if (coerced.length !== targetCount) {
    throw new Error("Planner output count mismatch");
  }
  return coerced;
}

function coerceCritic(raw: unknown, targetCount: number): CriticOutput {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid critic output");
  }
  const o = raw as Record<string, unknown>;
  const revisedItems = coercePlanItems({ items: o.revisedItems }, targetCount);
  return {
    summary: typeof o.summary === "string" ? o.summary.trim() : "",
    revisedItems,
  };
}

function coerceSupervisorDecision(raw: unknown): SupervisorDecision {
  if (!raw || typeof raw !== "object") throw new Error("Invalid supervisor decision");
  const o = raw as Record<string, unknown>;
  const nextAction = typeof o.nextAction === "string" ? o.nextAction : "FINALIZE";
  const confidenceRaw =
    o.reasoningState && typeof o.reasoningState === "object"
      ? (o.reasoningState as Record<string, unknown>).confidence
      : "medium";
  const confidence =
    confidenceRaw === "high" || confidenceRaw === "low" ? confidenceRaw : "medium";
  return {
    nextAction:
      nextAction === "TOOL_CALL" || nextAction === "AGENT_CALL" ? nextAction : "FINALIZE",
    targetName: typeof o.targetName === "string" ? o.targetName : "finalizer",
    args: o.args && typeof o.args === "object" ? (o.args as Record<string, unknown>) : {},
    reason: typeof o.reason === "string" ? o.reason : "",
    decisionIntent: typeof o.decisionIntent === "string" ? o.decisionIntent : "",
    decisionChecklist:
      o.decisionChecklist && typeof o.decisionChecklist === "object"
        ? {
            evidenceSufficient: Boolean(
              (o.decisionChecklist as Record<string, unknown>).evidenceSufficient
            ),
            citationCoverageSufficient: Boolean(
              (o.decisionChecklist as Record<string, unknown>).citationCoverageSufficient
            ),
            qualityGatePass: Boolean(
              (o.decisionChecklist as Record<string, unknown>).qualityGatePass
            ),
            policySafe: Boolean((o.decisionChecklist as Record<string, unknown>).policySafe),
          }
        : {
            evidenceSufficient: false,
            citationCoverageSufficient: false,
            qualityGatePass: false,
            policySafe: false,
          },
    reasoningState: {
      goalProgress:
        o.reasoningState && typeof o.reasoningState === "object"
          ? String((o.reasoningState as Record<string, unknown>).goalProgress || "")
          : "",
      knowns:
        o.reasoningState && typeof o.reasoningState === "object"
          ? toStringArray((o.reasoningState as Record<string, unknown>).knowns, 20)
          : [],
      unknowns:
        o.reasoningState && typeof o.reasoningState === "object"
          ? toStringArray((o.reasoningState as Record<string, unknown>).unknowns, 20)
          : [],
      hypotheses:
        o.reasoningState && typeof o.reasoningState === "object"
          ? toStringArray((o.reasoningState as Record<string, unknown>).hypotheses, 20)
          : [],
      confidence,
    },
  };
}

function getPlannerChatModel() {
  // Provider abstraction point: default OpenAI now, extensible for Anthropic/Groq/etc.
  if (config.llm.provider !== "openai") {
    throw new Error(`Unsupported LLM provider: ${config.llm.provider}`);
  }
  return new ChatOpenAI({
    apiKey: config.openai.apiKey,
    model: config.openai.model,
    temperature: 0.4,
  });
}

function selectModelForTask(params: {
  targetCount?: number;
  evidenceCount?: number;
}): string {
  const targetCount = Number(params.targetCount || 0);
  const evidenceCount = Number(params.evidenceCount || 0);
  const isComplex = targetCount >= 6 || evidenceCount >= 14;
  return isComplex ? config.llm.largeModel : config.llm.smallModel;
}

async function chatJsonLc(params: {
  system: string;
  user: string;
  temperature?: number;
  runName?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
  modelOverride?: string;
}): Promise<unknown> {
  const llm = new ChatOpenAI({
    apiKey: config.openai.apiKey,
    model: params.modelOverride || config.openai.model,
    temperature: params.temperature ?? 0.4,
  });
  const response = await llm
    .withConfig({
      runName: params.runName ?? "content-planning-llm-call",
      tags: params.tags ?? ["content-planning", "langgraph"],
      metadata: params.metadata ?? {},
    })
    .invoke([
      new SystemMessage(params.system),
      new HumanMessage(params.user),
    ]);
  const content =
    typeof response.content === "string"
      ? response.content
      : Array.isArray(response.content)
      ? response.content
          .map((p: any) => (typeof p?.text === "string" ? p.text : ""))
          .join("")
      : "";
  if (!content.trim()) {
    throw new Error("Model returned empty content");
  }
  const unfenced = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(unfenced) as unknown;
}

async function runWithRepair<T>(
  execute: () => Promise<unknown>,
  repair: () => Promise<unknown>,
  coerce: (raw: unknown) => T
): Promise<T> {
  try {
    return coerce(await execute());
  } catch {
    return coerce(await repair());
  }
}

export async function runStrategyAgent(params: {
  intake: Record<string, unknown>;
  evidence: RetrievalEvidence[];
  modelOverride?: string;
}): Promise<StrategyOutput> {
  const user = JSON.stringify(
    {
      intake: params.intake,
      evidence: params.evidence.slice(0, 12),
    },
    null,
    2
  );
  return runWithRepair(
    () =>
      chatJsonLc({
        system: STRATEGY_SYSTEM_PROMPT,
        user,
        temperature: 0.35,
        modelOverride: params.modelOverride,
        runName: "strategy-agent",
        tags: ["content-planning", "agent", "strategy"],
      }),
    () =>
      chatJsonLc({
        system: STRATEGY_SYSTEM_PROMPT,
        user: `Return valid JSON only.\n${user}`,
        temperature: 0.2,
        modelOverride: params.modelOverride,
        runName: "strategy-agent-repair",
        tags: ["content-planning", "agent", "strategy", "repair"],
      }),
    coerceStrategy
  );
}

export async function runPlannerAgent(params: {
  intake: Record<string, unknown>;
  strategy: StrategyOutput;
  evidence: RetrievalEvidence[];
  targetCount: number;
  modelOverride?: string;
}): Promise<PlanItemDraft[]> {
  const user = JSON.stringify(
    {
      targetCount: params.targetCount,
      intake: params.intake,
      strategy: params.strategy,
      evidence: params.evidence.slice(0, 16),
    },
    null,
    2
  );
  return runWithRepair(
    () =>
      chatJsonLc({
        system: PLANNER_SYSTEM_PROMPT,
        user,
        temperature: 0.5,
        modelOverride: params.modelOverride,
        runName: "planner-agent",
        tags: ["content-planning", "agent", "planner"],
      }),
    () =>
      chatJsonLc({
        system: PLANNER_SYSTEM_PROMPT,
        user: `Return valid JSON only.\n${user}`,
        temperature: 0.25,
        modelOverride: params.modelOverride,
        runName: "planner-agent-repair",
        tags: ["content-planning", "agent", "planner", "repair"],
      }),
    (raw) => coercePlanItems(raw, params.targetCount)
  );
}

export async function runCriticAgent(params: {
  intake: Record<string, unknown>;
  strategy: StrategyOutput;
  items: PlanItemDraft[];
  evidence: RetrievalEvidence[];
  modelOverride?: string;
}): Promise<CriticOutput> {
  const user = JSON.stringify(
    {
      intake: params.intake,
      strategy: params.strategy,
      items: params.items,
      evidence: params.evidence.slice(0, 16),
    },
    null,
    2
  );
  return runWithRepair(
    () =>
      chatJsonLc({
        system: CRITIC_SYSTEM_PROMPT,
        user,
        temperature: 0.35,
        modelOverride: params.modelOverride,
        runName: "critic-agent",
        tags: ["content-planning", "agent", "critic"],
      }),
    () =>
      chatJsonLc({
        system: CRITIC_SYSTEM_PROMPT,
        user: `Return valid JSON only.\n${user}`,
        temperature: 0.2,
        modelOverride: params.modelOverride,
        runName: "critic-agent-repair",
        tags: ["content-planning", "agent", "critic", "repair"],
      }),
    (raw) => coerceCritic(raw, params.items.length)
  );
}

type GraphNodeName = "strategy" | "planner" | "critic" | "finalizer";
type GraphToolName =
  | PlanningToolName;

type GraphToolEvent = {
  node: GraphNodeName;
  toolName: GraphToolName;
  status: "running" | "completed" | "failed";
  inputSummary?: string;
  outputSummary?: string;
  durationMs?: number;
  errorMessage?: string;
};

type GraphHooks = {
  onNodeStart?: (node: GraphNodeName) => void | Promise<void>;
  onNodeComplete?: (node: GraphNodeName) => void | Promise<void>;
  onNodeError?: (node: GraphNodeName, error: unknown) => void | Promise<void>;
  onToolEvent?: (event: GraphToolEvent) => void | Promise<void>;
};

const PlanningState = Annotation.Root({
  intake: Annotation<Record<string, unknown>>(),
  evidence: Annotation<RetrievalEvidence[]>(),
  targetCount: Annotation<number>(),
  strategy: Annotation<StrategyOutput | null>(),
  draftedItems: Annotation<PlanItemDraft[]>(),
  critic: Annotation<CriticOutput | null>(),
  finalItems: Annotation<PlanItemDraft[]>(),
});

export async function executePlanningGraph(params: {
  intake: Record<string, unknown>;
  evidence: RetrievalEvidence[];
  targetCount: number;
  hooks?: GraphHooks;
}): Promise<PlanningGraphResult> {
  // initialize provider abstraction (future provider-router can branch here)
  getPlannerChatModel();

  const hooks = params.hooks;
  const routedModel = selectModelForTask({
    targetCount: params.targetCount,
    evidenceCount: params.evidence.length,
  });
  const runTool = async <T>(params: {
    node: GraphNodeName;
    toolName: GraphToolName;
    inputSummary?: string;
    run: () => T | Promise<T>;
    outputSummary?: (output: T) => string | undefined;
  }): Promise<T> => {
    const startedAt = Date.now();
    await hooks?.onToolEvent?.({
      node: params.node,
      toolName: params.toolName,
      status: "running",
      inputSummary: params.inputSummary,
    });
    try {
      const output = await params.run();
      await hooks?.onToolEvent?.({
        node: params.node,
        toolName: params.toolName,
        status: "completed",
        durationMs: Math.max(1, Date.now() - startedAt),
        outputSummary: params.outputSummary?.(output),
      });
      return output;
    } catch (error) {
      await hooks?.onToolEvent?.({
        node: params.node,
        toolName: params.toolName,
        status: "failed",
        durationMs: Math.max(1, Date.now() - startedAt),
        errorMessage:
          error instanceof Error ? error.message.slice(0, 300) : "Unknown tool error",
      });
      throw error;
    }
  };
  const timeoutMs = Math.max(5000, Number(process.env.CONTENT_PLAN_NODE_TIMEOUT_MS) || 45000);
  const withTimeout = async <T>(node: GraphNodeName, task: Promise<T>): Promise<T> => {
    let timer: NodeJS.Timeout | null = null;
    try {
      return await Promise.race([
        task,
        new Promise<T>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`Node timeout: ${node}`)),
            timeoutMs
          );
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const graph = new StateGraph(PlanningState)
    .addNode("strategy", async (state) => {
      await hooks?.onNodeStart?.("strategy");
      try {
        const strategy = await withTimeout(
          "strategy",
          runStrategyAgent({
            intake: {
              ...state.intake,
              evidenceDigest: await runTool({
                node: "strategy",
                toolName: "buildEvidenceDigestTool",
                inputSummary: `evidence=${state.evidence.length}`,
                run: () => buildEvidenceDigestTool(state.evidence),
                outputSummary: (out) =>
                  `digestChars=${typeof out === "string" ? out.length : 0}`,
              }),
            },
            evidence: state.evidence,
            modelOverride: routedModel,
          })
        );
        await hooks?.onNodeComplete?.("strategy");
        return { strategy };
      } catch (e) {
        await hooks?.onNodeError?.("strategy", e);
        throw e;
      }
    })
    .addNode("planner", async (state) => {
      await hooks?.onNodeStart?.("planner");
      try {
        const draftedItems = await withTimeout(
          "planner",
          runPlannerAgent({
            intake: state.intake,
            strategy: state.strategy as StrategyOutput,
            evidence: state.evidence,
            targetCount: state.targetCount,
            modelOverride: routedModel,
          })
        );
        await hooks?.onNodeComplete?.("planner");
        return { draftedItems };
      } catch (e) {
        await hooks?.onNodeError?.("planner", e);
        throw e;
      }
    })
    .addNode("critic", async (state) => {
      await hooks?.onNodeStart?.("critic");
      try {
        const critic = await withTimeout(
          "critic",
          runCriticAgent({
            intake: state.intake,
            strategy: state.strategy as StrategyOutput,
            items: state.draftedItems,
            evidence: state.evidence,
            modelOverride: routedModel,
          })
        );
        await hooks?.onNodeComplete?.("critic");
        return { critic };
      } catch (e) {
        await hooks?.onNodeError?.("critic", e);
        throw e;
      }
    })
    .addNode("finalizer", async (state) => {
      await hooks?.onNodeStart?.("finalizer");
      try {
        const baseItems = state.critic?.revisedItems ?? state.draftedItems ?? [];
        const uniqueItems = await runTool({
          node: "finalizer",
          toolName: "enforceUniquenessTool",
          inputSummary: `items=${baseItems.length}`,
          run: () => enforceUniquenessTool(baseItems),
          outputSummary: (out) => `items=${out.length}`,
        });
        const citedItems = await runTool({
          node: "finalizer",
          toolName: "enforceCitationCoverageTool",
          inputSummary: `items=${uniqueItems.length}, evidence=${state.evidence.length}`,
          run: () => enforceCitationCoverageTool(uniqueItems, state.evidence),
          outputSummary: (out) =>
            `items=${out.length}, withCitations=${
              out.filter((x) => x.citationChunkIds.length > 0).length
            }`,
        });
        const quality = await runTool({
          node: "finalizer",
          toolName: "scorePlanQualityTool",
          inputSummary: `items=${citedItems.length}`,
          run: () => scorePlanQualityTool(citedItems),
          outputSummary: (out) =>
            `score=${out.score}, duplicates=${out.duplicateCount}, missingCitations=${out.missingCitationCount}`,
        });
        if (quality.score < 40) {
          throw new Error("Plan quality below threshold");
        }
        await hooks?.onNodeComplete?.("finalizer");
        return { finalItems: citedItems };
      } catch (e) {
        await hooks?.onNodeError?.("finalizer", e);
        throw e;
      }
    })
    .addEdge(START, "strategy")
    .addEdge("strategy", "planner")
    .addEdge("planner", "critic")
    .addEdge("critic", "finalizer")
    .addEdge("finalizer", END);

  const compiled = graph.compile();
  const out = await compiled.invoke(
    {
      intake: params.intake,
      evidence: params.evidence,
      targetCount: params.targetCount,
    },
    {
      runName: "content-planning-langgraph",
      tags: ["content-planning", "langgraph", "orchestration"],
      metadata: {
        targetCount: params.targetCount,
        evidenceCount: params.evidence.length,
        provider: config.llm.provider,
        modelRouted: routedModel,
      },
    }
  );

  if (!out.strategy || !out.critic || !out.finalItems?.length) {
    throw new Error("LangGraph planning pipeline returned incomplete output");
  }

  return {
    strategy: out.strategy,
    draftedItems: out.draftedItems,
    critic: out.critic,
    finalItems: out.finalItems,
  };
}

async function runClarifierAgent(params: {
  intake: Record<string, unknown>;
  evidence: RetrievalEvidence[];
  modelOverride?: string;
}): Promise<{ openQuestions: string[]; clarificationSummary: string; confidence: "high" | "medium" | "low" }> {
  const raw = await chatJsonLc({
    system: CLARIFIER_SYSTEM_PROMPT,
    user: JSON.stringify(
      {
        intake: params.intake,
        evidence: params.evidence.slice(0, 12),
      },
      null,
      2
    ),
    temperature: 0.25,
    modelOverride: params.modelOverride,
    runName: "clarifier-agent",
    tags: ["content-planning", "agent", "clarifier"],
  });
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const confidenceRaw = typeof o.confidence === "string" ? o.confidence.toLowerCase() : "medium";
  return {
    openQuestions: toStringArray(o.openQuestions, 12),
    clarificationSummary:
      typeof o.clarificationSummary === "string" ? o.clarificationSummary.trim() : "",
    confidence:
      confidenceRaw === "high" || confidenceRaw === "low"
        ? (confidenceRaw as "high" | "low")
        : "medium",
  };
}

async function runInsightAgent(params: {
  intake: Record<string, unknown>;
  evidence: RetrievalEvidence[];
  modelOverride?: string;
}): Promise<{ uniquePoints: string[]; voiceAnchors: string[]; sourceCoverageGaps: string[] }> {
  const raw = await chatJsonLc({
    system: INSIGHT_SYSTEM_PROMPT,
    user: JSON.stringify(
      {
        intake: params.intake,
        evidence: params.evidence.slice(0, 14),
      },
      null,
      2
    ),
    temperature: 0.3,
    modelOverride: params.modelOverride,
    runName: "insight-agent",
    tags: ["content-planning", "agent", "insight"],
  });
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    uniquePoints: toStringArray(o.uniquePoints, 20),
    voiceAnchors: toStringArray(o.voiceAnchors, 20),
    sourceCoverageGaps: toStringArray(o.sourceCoverageGaps, 20),
  };
}

async function runReflectionAgent(params: {
  intake: Record<string, unknown>;
  strategy: StrategyOutput | null;
  draftedItems: PlanItemDraft[];
  evidence: RetrievalEvidence[];
  modelOverride?: string;
}): Promise<{ qualityScore: number; qualityNotes: string[]; nextRecommendation: string }> {
  const raw = await chatJsonLc({
    system: REFLECTION_SYSTEM_PROMPT,
    user: JSON.stringify(
      {
        intake: params.intake,
        strategy: params.strategy,
        items: params.draftedItems,
        evidence: params.evidence.slice(0, 12),
      },
      null,
      2
    ),
    temperature: 0.2,
    modelOverride: params.modelOverride,
    runName: "reflection-agent",
    tags: ["content-planning", "agent", "reflection"],
  });
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const qualityScore = Math.max(0, Math.min(100, Number(o.qualityScore || 0)));
  return {
    qualityScore,
    qualityNotes: toStringArray(o.qualityNotes, 20),
    nextRecommendation:
      typeof o.nextRecommendation === "string" ? o.nextRecommendation : "plan",
  };
}

export async function executeAutonomousPlanningGraph(params: {
  workspaceId: string;
  planId: string;
  runId: string;
  intake: Record<string, unknown>;
  evidence: RetrievalEvidence[];
  targetCount: number;
  hooks?: GraphHooks;
}): Promise<AutonomousPlanningResult> {
  const policy = resolveExecutionPolicy({
    workspaceId: params.workspaceId,
    planId: params.planId,
  });
  const routedModel = selectModelForTask({
    targetCount: params.targetCount,
    evidenceCount: params.evidence.length,
  });
  const supervisorTrace: SupervisorDecision[] = [];
  const reasoningMemory: {
    workingMemory: string[];
    openQuestions: string[];
    evidenceCoverage: string[];
    decisionHistory: string[];
  } = {
    workingMemory: [],
    openQuestions: [],
    evidenceCoverage: [],
    decisionHistory: [],
  };
  const coreTools = createCorePlanningToolRegistry();
  const knowledgeTools = createKnowledgeToolRegistry({
    workspaceId: params.workspaceId,
    planId: params.planId,
    runId: params.runId,
  });
  const allTools: Record<string, { invoke: (input: string) => Promise<string> }> = {
    ...coreTools,
    ...knowledgeTools,
  };
  const allowedActions = {
    tools: ALL_PLANNING_TOOL_NAMES,
    agents: ALL_PLANNING_AGENT_NAMES,
  };

  let strategy: StrategyOutput | null = null;
  let draftedItems: PlanItemDraft[] = [];
  let critic: CriticOutput | null = null;
  let finalItems: PlanItemDraft[] = [];
  let reflectionResult: {
    qualityScore: number;
    qualityNotes: string[];
    nextRecommendation: string;
  } | null = null;
  let toolCalls = 0;
  const stageToolCalls = new Map<PlanningStage, number>();

  for (let i = 0; i < policy.maxLoopIterations; i += 1) {
    const rawDecision = await chatJsonLc({
      system: SUPERVISOR_SYSTEM_PROMPT,
      user: JSON.stringify(
        {
          allowedActions,
          state: {
            strategyBuilt: Boolean(strategy),
            draftedItemCount: draftedItems.length,
            criticReady: Boolean(critic),
            finalReady: finalItems.length > 0,
            reflection: reflectionResult,
            reasoningMemory,
          },
          intake: params.intake,
          evidenceCount: params.evidence.length,
          targetCount: params.targetCount,
        },
        null,
        2
      ),
      temperature: 0.2,
      modelOverride: routedModel,
      runName: "supervisor-agent",
      tags: ["content-planning", "agent", "supervisor"],
    });
    const decision = coerceSupervisorDecision(rawDecision);
    supervisorTrace.push(decision);

    if (decision.nextAction === "FINALIZE") {
      const canFinalize =
        decision.decisionChecklist.evidenceSufficient &&
        decision.decisionChecklist.citationCoverageSufficient &&
        decision.decisionChecklist.qualityGatePass &&
        decision.decisionChecklist.policySafe;
      if (!canFinalize) {
        reasoningMemory.openQuestions = [
          ...reasoningMemory.openQuestions,
          "Finalize blocked by decision checklist",
        ].slice(-10);
        continue;
      }
      break;
    }

    if (decision.nextAction === "TOOL_CALL") {
      const stage: PlanningStage = "reflection";
      const toolName = decision.targetName as PlanningToolName;
      const usedForStage = stageToolCalls.get(stage) ?? 0;
      const stageLimit = policy.stagePolicies[stage]?.maxToolCalls ?? 0;
      if (usedForStage >= stageLimit) {
        throw new Error(`Stage tool call limit reached for ${stage}`);
      }
      const outcome = await executeGuardedTool({
        policy,
        stage,
        toolName,
        args: decision.args,
        run: async () => {
          toolCalls += 1;
          stageToolCalls.set(stage, usedForStage + 1);
          const tool = allTools[toolName];
          if (!tool) {
            throw new Error(`Unsupported tool requested: ${toolName}`);
          }
          const mergedArgs = {
            ...decision.args,
            runId: params.runId,
            planId: params.planId,
            workspaceId: params.workspaceId,
            evidence: params.evidence,
            items: draftedItems,
          };
          const output = await tool.invoke(JSON.stringify(mergedArgs));
          const parsed = (() => {
            try {
              return JSON.parse(output);
            } catch {
              return output;
            }
          })();
          if (toolName === "enforceUniquenessTool" && Array.isArray(parsed)) {
            draftedItems = parsed as PlanItemDraft[];
          }
          if (toolName === "enforceCitationCoverageTool" && Array.isArray(parsed)) {
            draftedItems = parsed as PlanItemDraft[];
          }
          reasoningMemory.decisionHistory.push(`${toolName}:${decision.reason || "no-reason"}`);
          reasoningMemory.workingMemory = [
            ...reasoningMemory.workingMemory,
            `${toolName} executed`,
          ].slice(-24);
          if (toolName === "findCoverageGapsTool" && parsed && typeof parsed === "object") {
            const gaps = ((parsed as Record<string, unknown>).missingThemes ?? []) as string[];
            reasoningMemory.openQuestions = gaps.slice(0, 10);
          }
          if (toolName === "queryPlanKnowledgeTool" && parsed && typeof parsed === "object") {
            const chunks = ((parsed as Record<string, unknown>).chunks ?? []) as Array<Record<string, unknown>>;
            reasoningMemory.evidenceCoverage = chunks
              .map((c) => String(c.chunkId || ""))
              .filter(Boolean)
              .slice(0, 20);
          }
          return parsed;
        },
        onAudit: async (audit) => {
          await params.hooks?.onToolEvent?.({
            node: "finalizer",
            toolName: audit.targetName as any,
            status:
              audit.status === "approved"
                ? "running"
                : audit.status === "completed"
                ? "completed"
                : "failed",
            inputSummary: JSON.stringify(audit.args).slice(0, 300),
            durationMs: audit.durationMs,
            errorMessage: audit.errorMessage,
          });
        },
      });
      if (toolName === "scorePlanQualityTool" && outcome) {
        const q = outcome as {
          score: number;
          duplicateCount: number;
          missingCitationCount: number;
        };
        reflectionResult = {
          qualityScore: q.score,
          qualityNotes: [
            `duplicates=${q.duplicateCount}`,
            `missingCitations=${q.missingCitationCount}`,
          ],
          nextRecommendation: q.score < 55 ? "critic" : "finalize",
        };
      }
      if (toolCalls >= policy.maxCumulativeToolCalls) break;
      continue;
    }

    const agentName = decision.targetName as PlanningAgentName;
    assertGuardedAgentAllowed({
      policy,
      stage: "supervisor",
      agentName,
    });
    if (agentName === "clarifier") {
      await params.hooks?.onNodeStart?.("strategy");
      await runClarifierAgent({
        intake: params.intake,
        evidence: params.evidence,
        modelOverride: routedModel,
      });
      await params.hooks?.onNodeComplete?.("strategy");
      continue;
    }
    if (agentName === "insightExtractor") {
      await params.hooks?.onNodeStart?.("strategy");
      await runInsightAgent({
        intake: params.intake,
        evidence: params.evidence,
        modelOverride: routedModel,
      });
      await params.hooks?.onNodeComplete?.("strategy");
      continue;
    }
    if (agentName === "strategy") {
      await params.hooks?.onNodeStart?.("strategy");
      strategy = await runStrategyAgent({
        intake: params.intake,
        evidence: params.evidence,
        modelOverride: routedModel,
      });
      await params.hooks?.onNodeComplete?.("strategy");
      continue;
    }
    if (agentName === "planner") {
      await params.hooks?.onNodeStart?.("planner");
      draftedItems = await runPlannerAgent({
        intake: params.intake,
        strategy: strategy ?? {
          contentPillars: [],
          cadenceRationale: "",
          audienceIntentMap: [],
          risks: [],
          opportunities: [],
        },
        evidence: params.evidence,
        targetCount: params.targetCount,
        modelOverride: routedModel,
      });
      await params.hooks?.onNodeComplete?.("planner");
      continue;
    }
    if (agentName === "critic") {
      await params.hooks?.onNodeStart?.("critic");
      critic = await runCriticAgent({
        intake: params.intake,
        strategy: strategy ?? {
          contentPillars: [],
          cadenceRationale: "",
          audienceIntentMap: [],
          risks: [],
          opportunities: [],
        },
        items: draftedItems,
        evidence: params.evidence,
        modelOverride: routedModel,
      });
      draftedItems = critic.revisedItems;
      await params.hooks?.onNodeComplete?.("critic");
      continue;
    }
    if (agentName === "reflection") {
      reflectionResult = await runReflectionAgent({
        intake: params.intake,
        strategy,
        draftedItems,
        evidence: params.evidence,
        modelOverride: routedModel,
      });
      continue;
    }
    if (agentName === "finalizer") {
      await params.hooks?.onNodeStart?.("finalizer");
      const unique = enforceUniquenessTool(draftedItems);
      const cited = enforceCitationCoverageTool(unique, params.evidence);
      const quality = scorePlanQualityTool(cited);
      if (quality.score < 40) {
        throw new Error("Plan quality below threshold");
      }
      finalItems = cited;
      reasoningMemory.workingMemory.push("finalized");
      await params.hooks?.onNodeComplete?.("finalizer");
      break;
    }
  }

  if (!strategy) {
    strategy = await runStrategyAgent({
      intake: params.intake,
      evidence: params.evidence,
      modelOverride: routedModel,
    });
  }
  if (!draftedItems.length) {
    draftedItems = await runPlannerAgent({
      intake: params.intake,
      strategy,
      evidence: params.evidence,
      targetCount: params.targetCount,
      modelOverride: routedModel,
    });
  }
  if (!critic) {
    critic = await runCriticAgent({
      intake: params.intake,
      strategy,
      items: draftedItems,
      evidence: params.evidence,
      modelOverride: routedModel,
    });
  }
  if (!finalItems.length) {
    finalItems = enforceCitationCoverageTool(
      enforceUniquenessTool(critic.revisedItems),
      params.evidence
    );
  }

  return {
    strategy,
    draftedItems,
    critic,
    finalItems,
    supervisorTrace,
    policy,
    reflection: reflectionResult,
  };
}
