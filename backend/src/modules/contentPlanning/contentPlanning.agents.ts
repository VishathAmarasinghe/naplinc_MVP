import { ChatOpenAI } from "@langchain/openai";
import {
  AIMessage,
  BaseMessage,
  HumanMessage,
  SystemMessage,
  ToolMessage,
} from "@langchain/core/messages";
import { START, END, MessagesAnnotation, StateGraph, MemorySaver } from "@langchain/langgraph";
import { config } from "../../shared/config";
import {
  enforceCitationCoverageTool,
  enforceUniquenessTool,
  finalizePlanFallbackTool,
  type PlannerFinalArtifact,
  scorePlanQualityTool,
  createCorePlanningToolRegistry,
} from "./contentPlanning.tools";
import { createKnowledgeToolRegistry } from "./contentPlanning.knowledgeTools";
import { executeGuardedTool } from "./contentPlanning.executor";
import {
  ALL_PLANNING_TOOL_NAMES,
  resolveExecutionPolicy,
  type PlanningStage,
  type PlanningToolName,
  type ResolvedExecutionPolicy,
} from "./contentPlanning.policy";
import {
  PLANNER_TOOL_CATALOG,
  PRIMARY_PLANNER_SYSTEM_PROMPT,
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
  nextAction: "TOOL_CALL" | "FINALIZE";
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
  planningArtifact?: Record<string, unknown>;
  finalizationSource?: "planner" | "fallback";
  convergenceSignals?: {
    noProgressTurns: number;
    fallbackUsed: boolean;
    documentReadTruncatedPendingEnd?: number;
    readingDebtRemindersUsed?: number;
    readingDebtForceCleared?: boolean;
  };
};

type GraphNodeName = "planner_orchestrator";
type GraphToolName = PlanningToolName;

type GraphToolEvent = {
  node: GraphNodeName;
  toolName: GraphToolName;
  status: "running" | "completed" | "failed";
  inputSummary?: string;
  outputSummary?: string;
  durationMs?: number;
  errorMessage?: string;
};

type GraphSupervisorDecisionEvent = {
  sequence: number;
  decision: SupervisorDecision;
};

export type GraphStreamEvent = {
  mode: "updates" | "messages" | "tools" | "debug" | "values" | "custom" | "unknown";
  chunk: unknown;
};

type GraphHooks = {
  onNodeStart?: (node: GraphNodeName) => void | Promise<void>;
  onNodeComplete?: (node: GraphNodeName) => void | Promise<void>;
  onNodeError?: (node: GraphNodeName, error: unknown) => void | Promise<void>;
  onToolEvent?: (event: GraphToolEvent) => void | Promise<void>;
  onSupervisorDecision?: (event: GraphSupervisorDecisionEvent) => void | Promise<void>;
  onGraphStream?: (event: GraphStreamEvent) => void | Promise<void>;
};

function normalizeType(value: unknown): "TEXT" | "CAROUSEL" | "QUESTION" {
  const v = typeof value === "string" ? value.toUpperCase() : "TEXT";
  if (v === "CAROUSEL" || v === "QUESTION") return v;
  return "TEXT";
}

function toStringArray(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((x) => String(x)).filter(Boolean).slice(0, max);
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

function safeJsonParse(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function buildPlannerThreadId(workspaceId: string, planId: string, runId: string): string {
  return `${workspaceId}:${planId}:${runId}`;
}

function canonicalSourceIdentity(evidence: RetrievalEvidence): string {
  const type = String(evidence.sourceType || "").trim().toLowerCase();
  const label = String(evidence.sourceLabel || "").trim().toLowerCase();
  return `${type}::${label}`;
}

function buildCanonicalDocumentRefs(evidence: RetrievalEvidence[]) {
  const byCanonical = new Map<
    string,
    {
      documentId: string;
      sourceType: string | null;
      sourceLabel: string | null;
      previewHint: string;
      aliases: string[];
    }
  >();
  for (const e of evidence) {
    const canonical = canonicalSourceIdentity(e);
    if (!e.documentId || !canonical) continue;
    const existing = byCanonical.get(canonical);
    if (existing) {
      if (!existing.aliases.includes(e.documentId)) existing.aliases.push(e.documentId);
      continue;
    }
    byCanonical.set(canonical, {
      documentId: e.documentId,
      sourceType: e.sourceType ?? null,
      sourceLabel: e.sourceLabel ?? null,
      previewHint: String(e.textPreview || "").replace(/\s+/g, " ").slice(0, 120),
      aliases: [e.documentId],
    });
  }
  return Array.from(byCanonical.values());
}

function assertNoRawCorpusInPlannerPayload(payload: Record<string, unknown>) {
  const raw = JSON.stringify(payload);
  const blockedKeys = ["rawText", "content", "fullText", "documentText", "notesText"];
  for (const key of blockedKeys) {
    if (new RegExp(`"${key}"\\s*:`, "i").test(raw)) {
      throw new Error(`Planner payload hardening violation: raw corpus key '${key}' detected.`);
    }
  }
}

export function defaultRequiredThemesFromIntake(intake: Record<string, unknown>): string[] {
  const topic = String(intake.topic || "").trim();
  const goal = String(intake.goal || "").trim();
  const tokens = `${topic} ${goal}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2)
    .slice(0, 5);
  const baseline = ["audience pain", "proof points", "cta angles", "differentiation"];
  return Array.from(new Set([...tokens, ...baseline])).slice(0, 10);
}

/** Lets citation/uniqueness/quality tools run before finalize JSON exists (uses retrieval evidence). */
export function buildQualityStubDraftsFromEvidence(input: {
  targetCount: number;
  topic: string;
  evidence: RetrievalEvidence[];
}): PlanItemDraft[] {
  const topic = input.topic.trim() || "Content plan";
  const maxPosts = Math.min(Math.max(1, input.targetCount), 12);
  const ev = input.evidence;
  if (ev.length === 0) {
    return Array.from({ length: Math.min(maxPosts, 3) }).map((_, idx) => ({
      sequence: idx + 1,
      title: `Draft placeholder ${idx + 1}`,
      type: "TEXT" as const,
      description: topic.slice(0, 400),
      rationale: "stub_pending_finalize",
      citationChunkIds: [] as string[],
    }));
  }
  const n = Math.min(maxPosts, Math.max(ev.length, 1));
  return Array.from({ length: n }).map((_, idx) => ({
    sequence: idx + 1,
    title: `Angle ${idx + 1}: ${topic.slice(0, 100)}`,
    type: "TEXT" as const,
    description: String(ev[idx % ev.length]?.textPreview || topic).slice(0, 400),
    rationale: "stub_from_evidence",
    citationChunkIds: ev[idx % ev.length]?.chunkId ? [String(ev[idx % ev.length].chunkId)] : [],
  }));
}

function scopedToolArgs(params: {
  toolName: PlanningToolName;
  rawArgs: Record<string, unknown>;
  runId: string;
  planId: string;
  workspaceId: string;
  evidence: RetrievalEvidence[];
  draftedItems: PlanItemDraft[];
  intakeNotes: unknown;
  intake: Record<string, unknown>;
  targetCount: number;
}) {
  const base = {
    ...params.rawArgs,
    runId: params.runId,
    planId: params.planId,
    workspaceId: params.workspaceId,
  } as Record<string, unknown>;
  if (params.toolName === "buildEvidenceDigestTool") {
    return { ...base, evidence: params.evidence };
  }
  if (params.toolName === "enforceUniquenessTool" || params.toolName === "scorePlanQualityTool") {
    const items =
      params.draftedItems.length > 0
        ? params.draftedItems
        : buildQualityStubDraftsFromEvidence({
            targetCount: params.targetCount,
            topic: String(params.intake.topic || ""),
            evidence: params.evidence,
          });
    return { ...base, items };
  }
  if (params.toolName === "enforceCitationCoverageTool") {
    const items =
      params.draftedItems.length > 0
        ? params.draftedItems
        : buildQualityStubDraftsFromEvidence({
            targetCount: params.targetCount,
            topic: String(params.intake.topic || ""),
            evidence: params.evidence,
          });
    return { ...base, items, evidence: params.evidence };
  }
  if (params.toolName === "finalizePlanFallbackTool") {
    return {
      ...base,
      targetCount: Number(params.rawArgs.targetCount || params.draftedItems.length || 1),
      topic: String(params.rawArgs.topic || ""),
      draftedItems: params.draftedItems,
      evidence: params.evidence,
      qualityNotes: [],
    };
  }
  if (params.toolName === "getIntakeNotesTool") {
    return { ...base, intakeNotes: params.intakeNotes };
  }
  if (params.toolName === "findCoverageGapsTool") {
    const intake = params.intake;
    const audiences = Array.isArray(intake.audiences)
      ? (intake.audiences as unknown[]).map((x) => String(x)).filter(Boolean).join(", ")
      : "";
    const goal = String(params.rawArgs.goal || intake.goal || "").trim();
    const audience = String(
      params.rawArgs.audience || audiences || intake.audienceNotes || ""
    ).trim();
    const themesArg = params.rawArgs.requiredThemes;
    const requiredThemes =
      Array.isArray(themesArg) && themesArg.length > 0
        ? themesArg.map((x) => String(x).trim()).filter(Boolean)
        : defaultRequiredThemesFromIntake(intake);
    return {
      ...base,
      goal,
      audience,
      requiredThemes,
    };
  }
  return base;
}

export const __agentInternalsForTests = {
  buildCanonicalDocumentRefs,
  scopedToolArgs,
  buildPlannerThreadId,
  plannerSystemPrompt,
  assertNoRawCorpusInPlannerPayload,
  defaultRequiredThemesFromIntake,
  buildQualityStubDraftsFromEvidence,
};

function plannerSystemPrompt(): string {
  return [
    PRIMARY_PLANNER_SYSTEM_PROMPT,
    "RUNTIME OVERRIDE: Follow the CONTENT UNDERSTANDING section in the primary prompt before emitting finalize JSON.",
    "RUNTIME OVERRIDE: This runtime uses native tool-calling.",
    "When tools are still needed, call tools directly.",
    "When you are ready to finalize, do NOT call tools; return one JSON object in assistant content using this shape:",
    '{"requestedPostCount": number, "primaryPosts": [{"sequence": number, "title": string, "contentType": "TEXT" | "CAROUSEL" | "QUESTION", "topic": string, "coverage": {"whatToCover": string[]}, "hookOptions": string[], "citationChunkIds": string[]}], "contentPillarsBreakdown": [{"pillar": string}], "qualityNotes": string[]}',
    "Do not wrap JSON in markdown fences.",
    "GOAL CONTRACT (must be used each turn):",
    "- First align on who the user is, what they need, why this plan matters now, and success criteria.",
    "- Keep goal contract fields explicit in your reasoning and action choice.",
    "INTELLIGENT READING POLICY:",
    "- Do not full-read documents by default.",
    "- Prefer progressive reading: getDocumentStatsTool -> listDocumentPagesTool/readDocumentSectionsTool -> readDocumentTool only if still insufficient.",
    "- Use vector retrieval (queryPlanKnowledgeTool) as a fallback when reading coverage is still insufficient.",
    "- Avoid repeated identical tool calls unless new evidence arrived.",
    "TRUNCATED READ RULE:",
    "- If readDocumentTool returns truncated=true with nextCursor, you must continue reading (same documentId, mode char_range with start=nextCursor) until truncated=false before finalizing.",
  ].join("\n");
}

function buildToolSchemas() {
  const catalogByName = new Map(
    (PLANNER_TOOL_CATALOG.tools as readonly any[]).map((t) => [String(t.name), t])
  );
  return ALL_PLANNING_TOOL_NAMES.map((toolName) => {
    const row = catalogByName.get(toolName);
    const requiredArgs = Array.isArray(row?.requiredArgs)
      ? (row.requiredArgs as string[])
      : [];
    const argTypeHints: Record<string, any> = {
      documentId: { type: "string" },
      chunkId: { type: "string" },
      query: { type: "string" },
      goal: { type: "string" },
      audience: { type: "string" },
      focus: { type: "string" },
      mode: { type: "string" },
      page: { type: "number" },
      topK: { type: "number" },
      windowSize: { type: "number" },
      chunksPerPage: { type: "number" },
      pageSizeChars: { type: "number" },
      maxChars: { type: "number" },
      start: { type: "number" },
      end: { type: "number" },
      startLine: { type: "number" },
      endLine: { type: "number" },
      requiredThemes: { type: "array", items: { type: "string" } },
      chunkIds: { type: "array", items: { type: "string" } },
      sourceTypes: { type: "array", items: { type: "string" } },
      evidence: { type: "array", items: { type: "object" } },
      draftedItems: { type: "array", items: { type: "object" } },
      items: { type: "array", items: { type: "object" } },
      qualityNotes: { type: "array", items: { type: "string" } },
      targetCount: { type: "number" },
      topic: { type: "string" },
      intakeNotes: {
        oneOf: [{ type: "array", items: { type: "string" } }, { type: "string" }],
      },
      schemaHint: { type: "string" },
    };
    const properties = requiredArgs.reduce<Record<string, any>>((acc, arg) => {
      acc[arg] = {
        ...(argTypeHints[arg] || { type: "string" }),
        description: `Argument '${arg}' for ${toolName}`,
      };
      return acc;
    }, {});
    return {
      type: "function",
      function: {
        name: toolName,
        description: String(row?.purpose || `${toolName} planning tool`),
        parameters: {
          type: "object",
          properties,
          required: requiredArgs,
          additionalProperties: true,
        },
      },
    };
  });
}

async function executeAutonomousPlanningGraphImpl(params: {
  workspaceId: string;
  planId: string;
  runId: string;
  threadId?: string;
  intake: Record<string, unknown>;
  evidence: RetrievalEvidence[];
  targetCount: number;
  hooks?: GraphHooks;
}): Promise<AutonomousPlanningResult> {
  const policy = resolveExecutionPolicy({
    workspaceId: params.workspaceId,
    planId: params.planId,
  });
  const modelName = selectModelForTask({
    targetCount: params.targetCount,
    evidenceCount: params.evidence.length,
  });
  const llm = new ChatOpenAI({
    apiKey: config.openai.apiKey,
    model: modelName,
    temperature: 0.2,
  }).bindTools(buildToolSchemas(), { strict: false });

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

  const supervisorTrace: SupervisorDecision[] = [];
  const reasoningMemory = {
    workingMemory: [] as string[],
    openQuestions: [] as string[],
    evidenceCoverage: [] as string[],
    decisionHistory: [] as string[],
  };

  let toolCalls = 0;
  const stageToolCalls = new Map<PlanningStage, number>();
  let consecutiveNoProgressTurns = 0;
  let haltPlannerLoop = false;
  let draftedItems: PlanItemDraft[] = [];
  const executedToolSignatures = new Set<string>();
  const executedToolSignatureProgressTick = new Map<string, number>();
  let lastToolName = "";
  let sameToolStreak = 0;
  const perSourceReadBudget = new Map<string, number>();
  const docReadProgress = new Map<
    string,
    {
      statsRead: boolean;
      pagesListed: boolean;
      sectionsRead: boolean;
      fullRead: boolean;
      recommendedReadMode?: "full" | "section_or_page" | "page_or_range";
    }
  >();
  let reflectionResult: {
    qualityScore: number;
    qualityNotes: string[];
    nextRecommendation: string;
  } | null = null;
  let finalArtifactCandidate: Record<string, unknown> | null = null;
  let finalizationSource: "planner" | "fallback" = "planner";
  let progressTick = 0;
  const pendingDocumentReads = new Map<string, { nextCursor: number; totalChars: number }>();
  let readingDebtReminderCount = 0;
  let readingDebtForceCleared = false;
  const maxReadingDebtReminders = 12;

  const goalContract = {
    whoAmI: String((params.intake as any)?.authorPersona || (params.intake as any)?.brand || "Creator"),
    whatToDo: String(
      (params.intake as any)?.goalStatement ||
        (params.intake as any)?.goal ||
        "Create an evidence-grounded content plan"
    ),
    whyNow: String((params.intake as any)?.whyNow || "Build authority and generate qualified demand"),
    successCriteria: {
      targetCount: params.targetCount,
      coverage: ["topic", "audiencePain", "proofPoints", "ctaAngles"],
      qualityFloor: 40,
      citationRequired: true,
    },
  };
  const documentRefs = buildCanonicalDocumentRefs(params.evidence).slice(0, 20);
  const intakeNotes =
    params.intake.knowledgeBase && typeof params.intake.knowledgeBase === "object"
      ? ((params.intake.knowledgeBase as Record<string, unknown>).notes ?? [])
      : [];
  const notesCount = Array.isArray(intakeNotes) ? intakeNotes.length : 0;
  const intakeSummary = {
    topic: String((params.intake as any)?.topic || ""),
    goal: String((params.intake as any)?.goal || ""),
    audiences: Array.isArray((params.intake as any)?.audiences) ? (params.intake as any).audiences : [],
    requestedPostCount: params.targetCount,
    constraints:
      (params.intake as any)?.constraints && typeof (params.intake as any).constraints === "object"
        ? (params.intake as any).constraints
        : {},
  };

  const plannerPayload: Record<string, unknown> = {
    role: "single-primary-planner",
    runMeta: {
      workspaceId: params.workspaceId,
      planId: params.planId,
      runId: params.runId,
      threadId: params.threadId ?? buildPlannerThreadId(params.workspaceId, params.planId, params.runId),
    },
    goalContract,
    intakeSummary,
    documentRefs,
    knowledgeSignals: {
      notesCount,
      notesFetchTool: "getIntakeNotesTool",
      evidenceChunkCount: params.evidence.length,
      sourceRefCount: documentRefs.length,
    },
    reasoningMemory: {
      workingMemory: [],
      openQuestions: [],
      evidenceCoverage: [],
      decisionHistory: [],
    },
    allowedActions: {
      tools: ALL_PLANNING_TOOL_NAMES,
    },
    toolCatalogVersion: PLANNER_TOOL_CATALOG.version,
  };

  const parseArtifactFromContent = (content: unknown): Record<string, unknown> | null => {
    const raw =
      typeof content === "string"
        ? content
        : Array.isArray(content)
        ? content.map((p: any) => (typeof p?.text === "string" ? p.text : "")).join("")
        : "";
    if (!raw.trim()) return null;
    const parsed = safeJsonParse(raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim());
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  };

  const compactMemorySnapshot = () => ({
    workingMemory: reasoningMemory.workingMemory.slice(-8),
    openQuestions: reasoningMemory.openQuestions.slice(0, 8),
    evidenceCoverage: reasoningMemory.evidenceCoverage.slice(0, 16),
    decisionHistory: reasoningMemory.decisionHistory.slice(-16),
    pendingDocumentReads: Object.fromEntries(pendingDocumentReads.entries()),
    readingDebtReminderCount,
  });

  const plannerNode = async (state: typeof MessagesAnnotation.State) => {
    const response = await llm.invoke([
      new SystemMessage(plannerSystemPrompt()),
      new SystemMessage(`COMPACT_MEMORY_SNAPSHOT=${JSON.stringify(compactMemorySnapshot())}`),
      ...(state.messages ?? []),
    ]);
    const ai = AIMessage.isInstance(response)
      ? response
      : new AIMessage({ content: String((response as any)?.content ?? "") });
    const toolCall = (ai.tool_calls ?? [])[0];
    if (!toolCall) {
      const parsed = parseArtifactFromContent(ai.content);
      if (pendingDocumentReads.size > 0) {
        finalArtifactCandidate = null;
      } else {
        finalArtifactCandidate = parsed;
      }
    }
    const decision: SupervisorDecision = toolCall
      ? {
          nextAction: "TOOL_CALL",
          targetName: String(toolCall.name || ""),
          args:
            toolCall.args && typeof toolCall.args === "object"
              ? (toolCall.args as Record<string, unknown>)
              : {},
          reason: "LLM emitted tool call",
          decisionIntent: "Tool-based follow-up",
          decisionChecklist: {
            evidenceSufficient: false,
            citationCoverageSufficient: false,
            qualityGatePass: false,
            policySafe: true,
          },
          reasoningState: {
            goalProgress: "continuing",
            knowns: reasoningMemory.workingMemory.slice(-4),
            unknowns: reasoningMemory.openQuestions.slice(0, 4),
            hypotheses: [],
            confidence: "medium",
          },
        }
      : {
          nextAction: "FINALIZE",
          targetName: "FINALIZE",
          args: {},
          reason: "No tool calls requested",
          decisionIntent: "Finalize with current evidence",
          decisionChecklist: {
            evidenceSufficient: true,
            citationCoverageSufficient: true,
            qualityGatePass: true,
            policySafe: true,
          },
          reasoningState: {
            goalProgress: "ready-to-finalize",
            knowns: reasoningMemory.workingMemory.slice(-4),
            unknowns: reasoningMemory.openQuestions.slice(0, 4),
            hypotheses: [],
            confidence: "medium",
          },
        };
    supervisorTrace.push(decision);
    await params.hooks?.onSupervisorDecision?.({
      sequence: supervisorTrace.length,
      decision,
    });
    return { messages: [ai] };
  };

  const readingDebtReminderNode = async () => {
    readingDebtReminderCount += 1;
    if (pendingDocumentReads.size > 0 && readingDebtReminderCount >= maxReadingDebtReminders) {
      pendingDocumentReads.clear();
      readingDebtForceCleared = true;
      reasoningMemory.decisionHistory.push("reading_debt_force_cleared");
    }
    const payload = {
      type: "runtime_reading_debt",
      message: readingDebtForceCleared
        ? "Maximum reading reminders reached. Finalize with available evidence; mention any incomplete document reads in qualityNotes."
        : "A document read returned truncated=true. You must call readDocumentTool again with the same documentId, mode \"char_range\", start=nextCursor from the last read, end<=totalChars from range. Repeat until truncated=false before outputting final JSON.",
      pendingDocumentReads: Object.fromEntries(pendingDocumentReads.entries()),
      reminderIndex: readingDebtReminderCount,
    };
    return { messages: [new HumanMessage(JSON.stringify(payload))] };
  };

  const toolNode = async (state: typeof MessagesAnnotation.State) => {
    const last = state.messages.at(-1);
    if (!last || !AIMessage.isInstance(last)) {
      return { messages: [] as BaseMessage[] };
    }
    const outMessages: BaseMessage[] = [];
    const toolCallsInTurn = last.tool_calls ?? [];
    const perTurnToolCounts = new Map<string, number>();
    const perTurnReadDocIds = new Set<string>();
    let successfulToolExecutions = 0;
    const appendToolError = (toolName: PlanningToolName, tcId: string | undefined, message: string) => {
      outMessages.push(
        new ToolMessage({
          content: JSON.stringify({ error: message }),
          tool_call_id: String(tcId || toolName),
          name: toolName,
        })
      );
    };
    for (const tc of toolCallsInTurn) {
      const toolName = String(tc.name || "") as PlanningToolName;
      const perTurnCount = (perTurnToolCounts.get(toolName) ?? 0) + 1;
      perTurnToolCounts.set(toolName, perTurnCount);
      if (perTurnCount > 3) {
        const message = `Per-turn call cap reached for ${toolName}; narrow to fewer focused calls.`;
        await params.hooks?.onToolEvent?.({
          node: "planner_orchestrator",
          toolName,
          status: "failed",
          inputSummary: "skipped due to per-turn same-tool cap",
          errorMessage: message,
        });
        appendToolError(toolName, String(tc.id || ""), message);
        continue;
      }
      const stage: PlanningStage = "planner_orchestrator";
      if (!(toolName in allTools)) {
        const message = `Supervisor requested unknown tool: ${toolName}`;
        await params.hooks?.onToolEvent?.({
          node: "planner_orchestrator",
          toolName,
          status: "failed",
          inputSummary: JSON.stringify(tc.args ?? {}).slice(0, 300),
          errorMessage: message,
        });
        appendToolError(toolName, String(tc.id || ""), message);
        continue;
      }
      const usedForStage = stageToolCalls.get(stage) ?? 0;
      const stageLimit = policy.stagePolicies[stage]?.maxToolCalls ?? 0;
      if (usedForStage >= stageLimit) {
        const message = `Stage tool call limit reached for ${stage}`;
        await params.hooks?.onToolEvent?.({
          node: "planner_orchestrator",
          toolName,
          status: "failed",
          inputSummary: JSON.stringify(tc.args ?? {}).slice(0, 300),
          errorMessage: message,
        });
        appendToolError(toolName, String(tc.id || ""), message);
        continue;
      }
      const rawArgs =
        tc.args && typeof tc.args === "object" ? (tc.args as Record<string, unknown>) : {};
      const toolSignature = `${toolName}:${JSON.stringify(rawArgs)}`;
      const seenAtTick = executedToolSignatureProgressTick.get(toolSignature);
      if (typeof seenAtTick === "number" && seenAtTick === progressTick) {
        const message = "Duplicate tool call blocked by intelligent routing policy";
        await params.hooks?.onToolEvent?.({
          node: "planner_orchestrator",
          toolName,
          status: "failed",
          inputSummary: JSON.stringify(rawArgs).slice(0, 300),
          errorMessage: message,
        });
        appendToolError(toolName, String(tc.id || ""), message);
        continue;
      }

      const docId = typeof rawArgs.documentId === "string" ? rawArgs.documentId : "";
      const progress = docId
        ? docReadProgress.get(docId) ?? {
            statsRead: false,
            pagesListed: false,
            sectionsRead: false,
            fullRead: false,
          }
        : null;
      const isReadLikeTool =
        toolName === "readDocumentTool" ||
        toolName === "readDocumentSectionsTool" ||
        toolName === "listDocumentPagesTool";
      if (isReadLikeTool && docId) {
        perTurnReadDocIds.add(docId);
        if (perTurnReadDocIds.size > 2) {
          const message =
            "Per-turn progressive reading limit reached (max 2 distinct docs). Focus current documents first.";
          appendToolError(toolName, String(tc.id || ""), message);
          continue;
        }
        const readBudget = (perSourceReadBudget.get(docId) ?? 0) + 1;
        perSourceReadBudget.set(docId, readBudget);
        if (readBudget > 4) {
          const message =
            "Per-source read budget exceeded for this run (max 4 reads). Use retrieval/gap tools or finalize.";
          appendToolError(toolName, String(tc.id || ""), message);
          continue;
        }
      }
      if (isReadLikeTool && progress && !progress.statsRead) {
        const message =
          "Stats-first policy: run getDocumentStatsTool for this document before page/section/full reads.";
        await params.hooks?.onToolEvent?.({
          node: "planner_orchestrator",
          toolName,
          status: "failed",
          inputSummary: JSON.stringify(rawArgs).slice(0, 300),
          errorMessage: message,
        });
        appendToolError(toolName, String(tc.id || ""), message);
        continue;
      }
      if (toolName === "getDocumentStatsTool" && sameToolStreak >= 6) {
        const message =
          "Stats streak limit reached. Use listDocumentPagesTool/readDocumentSectionsTool/queryPlanKnowledgeTool before more stats calls.";
        await params.hooks?.onToolEvent?.({
          node: "planner_orchestrator",
          toolName,
          status: "failed",
          inputSummary: JSON.stringify(rawArgs).slice(0, 300),
          errorMessage: message,
        });
        appendToolError(toolName, String(tc.id || ""), message);
        continue;
      }
      const fullReadAllowedByStats =
        progress?.recommendedReadMode === "full" ||
        progress?.sectionsRead ||
        progress?.pagesListed;
      if (toolName === "readDocumentTool" && progress && !fullReadAllowedByStats) {
        const message =
          "Full read blocked: run getDocumentStatsTool and listDocumentPagesTool/readDocumentSectionsTool first unless stats recommend full read.";
        await params.hooks?.onToolEvent?.({
          node: "planner_orchestrator",
          toolName,
          status: "failed",
          inputSummary: JSON.stringify(rawArgs).slice(0, 300),
          errorMessage: message,
        });
        appendToolError(toolName, String(tc.id || ""), message);
        continue;
      }
      let outcome: unknown;
      try {
        outcome = await executeGuardedTool({
          policy,
          stage,
          toolName,
          args: rawArgs,
          run: async () => {
            toolCalls += 1;
            stageToolCalls.set(stage, usedForStage + 1);
            const tool = allTools[toolName];
            const mergedArgs = scopedToolArgs({
              toolName,
              rawArgs,
              runId: params.runId,
              planId: params.planId,
              workspaceId: params.workspaceId,
              evidence: params.evidence,
              draftedItems,
              intakeNotes,
              intake: params.intake,
              targetCount: params.targetCount,
            });
            const output = await tool.invoke(JSON.stringify(mergedArgs));
            const parsed = safeJsonParse(output);
            if (toolName === "enforceUniquenessTool" && Array.isArray(parsed)) {
              draftedItems = parsed as PlanItemDraft[];
            }
            if (toolName === "enforceCitationCoverageTool" && Array.isArray(parsed)) {
              draftedItems = parsed as PlanItemDraft[];
            }
            if (toolName === "queryPlanKnowledgeTool" && parsed && typeof parsed === "object") {
              const chunks = ((parsed as Record<string, unknown>).chunks ?? []) as Array<
                Record<string, unknown>
              >;
              reasoningMemory.evidenceCoverage = chunks
                .map((c) => String(c.chunkId || ""))
                .filter(Boolean)
                .slice(0, 20);
              reasoningMemory.workingMemory = [
                ...reasoningMemory.workingMemory,
                `retrieval_hits=${chunks.length}`,
              ].slice(-24);
            }
            if (toolName === "getDocumentStatsTool" && parsed && typeof parsed === "object") {
              const stats = parsed as Record<string, unknown>;
              reasoningMemory.workingMemory = [
                ...reasoningMemory.workingMemory,
                `doc_stats:${docId}:mode=${String(stats.recommendedReadMode || "n/a")}`,
              ].slice(-24);
            }
            if (
              toolName === "findCoverageGapsTool" &&
              parsed &&
              typeof parsed === "object" &&
              !("error" in (parsed as Record<string, unknown>))
            ) {
              const gaps = ((parsed as Record<string, unknown>).missingThemes ?? []) as string[];
              reasoningMemory.openQuestions = gaps.slice(0, 10);
              reasoningMemory.workingMemory = [
                ...reasoningMemory.workingMemory,
                `coverage_gaps=${gaps.length}`,
              ].slice(-24);
            }
            if (
              toolName === "scorePlanQualityTool" &&
              parsed &&
              typeof parsed === "object" &&
              !("error" in (parsed as Record<string, unknown>))
            ) {
              const q = parsed as { score: number; duplicateCount: number; missingCitationCount: number };
              reflectionResult = {
                qualityScore: Number(q.score || 0),
                qualityNotes: [
                  `duplicates=${Number(q.duplicateCount || 0)}`,
                  `missingCitations=${Number(q.missingCitationCount || 0)}`,
                ],
                nextRecommendation: Number(q.score || 0) < 55 ? "critic" : "finalize",
              };
            }
            if (toolName === "readDocumentTool" && parsed && typeof parsed === "object" && docId) {
              const p = parsed as Record<string, unknown>;
              const truncated = p.truncated === true;
              const nextCur = p.nextCursor;
              const range = (p.range ?? {}) as Record<string, unknown>;
              const totalChars = Number(range.totalChars ?? 0);
              if (truncated && typeof nextCur === "number") {
                pendingDocumentReads.set(docId, { nextCursor: nextCur, totalChars });
                reasoningMemory.workingMemory = [
                  ...reasoningMemory.workingMemory,
                  `read_truncated:${docId}:next=${nextCur}/${totalChars}`,
                ].slice(-24);
                if (progress) {
                  progress.fullRead = false;
                  docReadProgress.set(docId, progress);
                }
              } else {
                pendingDocumentReads.delete(docId);
                if (progress) {
                  progress.fullRead = true;
                  docReadProgress.set(docId, progress);
                }
              }
            }
            if (progress && docId) {
              if (toolName === "getDocumentStatsTool") {
                progress.statsRead = true;
                const p = parsed as Record<string, unknown>;
                const mode = p?.recommendedReadMode;
                if (mode === "full" || mode === "section_or_page" || mode === "page_or_range") {
                  progress.recommendedReadMode = mode;
                }
              }
              if (toolName === "listDocumentPagesTool") progress.pagesListed = true;
              if (toolName === "readDocumentSectionsTool") progress.sectionsRead = true;
              docReadProgress.set(docId, progress);
            }
            if (toolName === lastToolName) sameToolStreak += 1;
            else {
              lastToolName = toolName;
              sameToolStreak = 1;
            }
            return parsed;
          },
          onAudit: async (audit) => {
            await params.hooks?.onToolEvent?.({
              node: "planner_orchestrator",
              toolName: audit.targetName as GraphToolName,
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
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await params.hooks?.onToolEvent?.({
          node: "planner_orchestrator",
          toolName,
          status: "failed",
          inputSummary: JSON.stringify(rawArgs).slice(0, 300),
          errorMessage: message,
        });
        appendToolError(toolName, String(tc.id || ""), message);
        continue;
      }
      executedToolSignatures.add(toolSignature);
      executedToolSignatureProgressTick.set(toolSignature, progressTick);
      reasoningMemory.decisionHistory.push(`${toolName}:ok`);
      successfulToolExecutions += 1;
      progressTick += 1;
      reasoningMemory.workingMemory = [...reasoningMemory.workingMemory, `${toolName} executed`].slice(
        -24
      );
      outMessages.push(
        new ToolMessage({
          content:
            typeof outcome === "string" ? outcome : JSON.stringify(outcome).slice(0, 20_000),
          tool_call_id: String(tc.id || toolName),
          name: toolName,
        })
      );
      if (toolCalls >= policy.maxCumulativeToolCalls) {
        break;
      }
    }
    if (successfulToolExecutions === 0) {
      consecutiveNoProgressTurns += 1;
      reasoningMemory.decisionHistory.push(`no_progress_turn_${consecutiveNoProgressTurns}`);
      if (consecutiveNoProgressTurns >= 3) {
        haltPlannerLoop = true;
      }
    } else {
      consecutiveNoProgressTurns = 0;
    }
    return { messages: outMessages };
  };

  const shouldContinue = (state: typeof MessagesAnnotation.State) => {
    const last = state.messages.at(-1);
    if (!last || !AIMessage.isInstance(last)) return END;
    if ((last.tool_calls ?? []).length > 0 && toolCalls < policy.maxCumulativeToolCalls) {
      return "toolNode";
    }
    if (pendingDocumentReads.size > 0) {
      return "readingDebtReminderNode";
    }
    return END;
  };
  const shouldReturnToPlanner = () => {
    if (haltPlannerLoop) return END;
    return "plannerNode" as const;
  };

  const checkpointer = new MemorySaver();
  const graph = new StateGraph(MessagesAnnotation)
    .addNode("plannerNode", plannerNode)
    .addNode("toolNode", toolNode)
    .addNode("readingDebtReminderNode", readingDebtReminderNode)
    .addEdge(START, "plannerNode")
    .addConditionalEdges("plannerNode", shouldContinue, ["toolNode", "readingDebtReminderNode", END])
    .addEdge("readingDebtReminderNode", "plannerNode")
    .addConditionalEdges("toolNode", shouldReturnToPlanner, ["plannerNode", END])
    .compile({ checkpointer });

  await params.hooks?.onNodeStart?.("planner_orchestrator");
  try {
    assertNoRawCorpusInPlannerPayload(plannerPayload);
    await (graph as any).invoke(
      {
        messages: [new HumanMessage(JSON.stringify(plannerPayload, null, 2))],
      },
      {
        configurable: {
          thread_id:
            params.threadId ?? buildPlannerThreadId(params.workspaceId, params.planId, params.runId),
        },
        recursionLimit: Math.max(8, policy.maxLoopIterations * 2),
      } as any
    );
    await params.hooks?.onNodeComplete?.("planner_orchestrator");
  } catch (error) {
    await params.hooks?.onNodeError?.("planner_orchestrator", error);
    throw error;
  }

  if (!finalArtifactCandidate) {
    finalArtifactCandidate = finalizePlanFallbackTool({
      targetCount: params.targetCount,
      topic: String((params.intake as any)?.topic || ""),
      qualityNotes: reasoningMemory.decisionHistory.slice(-6),
      draftedItems,
      evidence: params.evidence,
    }) as unknown as Record<string, unknown>;
    finalizationSource = "fallback";
  }

  const fallbackPosts = (finalArtifactCandidate as PlannerFinalArtifact)?.primaryPosts;
  if (!Array.isArray(fallbackPosts) || fallbackPosts.length === 0) {
    finalArtifactCandidate = finalizePlanFallbackTool({
      targetCount: params.targetCount,
      topic: String((params.intake as any)?.topic || ""),
      qualityNotes: ["planner_artifact_invalid_repaired"],
      draftedItems,
      evidence: params.evidence,
    }) as unknown as Record<string, unknown>;
    finalizationSource = "fallback";
  }

  const planningArtifact: Record<string, unknown> = finalArtifactCandidate as Record<string, unknown>;
  const primaryPostsRaw = Array.isArray(planningArtifact.primaryPosts)
    ? (planningArtifact.primaryPosts as Array<Record<string, unknown>>)
    : [];
  const drafted = primaryPostsRaw.slice(0, params.targetCount).map((post, idx) => ({
    sequence: idx + 1,
    title: String(post.title || `Post ${idx + 1}`).slice(0, 240),
    type: normalizeType(post.contentType),
    description: Array.isArray((post.coverage as Record<string, unknown>)?.whatToCover)
      ? (((post.coverage as Record<string, unknown>).whatToCover as unknown[]) as string[])
          .map((x) => String(x))
          .slice(0, 4)
          .join(" ")
          .slice(0, 1200)
      : String((post as Record<string, unknown>).topic || "").slice(0, 1200),
    rationale: Array.isArray((post as Record<string, unknown>).hookOptions)
      ? ((post as Record<string, unknown>).hookOptions as unknown[])
          .map((x) => String(x))
          .slice(0, 3)
          .join(" | ")
          .slice(0, 1000)
      : String((post as Record<string, unknown>).whyCandidate || "").slice(0, 1000),
    citationChunkIds: toStringArray((post as Record<string, unknown>).citationChunkIds, 12),
  }));
  if (drafted.length === 0) {
    throw new Error("Planner returned invalid final artifact: primaryPosts is empty.");
  }

  const unique = enforceUniquenessTool(drafted);
  const cited = enforceCitationCoverageTool(unique, params.evidence);
  const quality = scorePlanQualityTool(cited);
  reflectionResult = reflectionResult ?? {
    qualityScore: quality.score,
    qualityNotes: [
      `duplicates=${quality.duplicateCount}`,
      `missingCitations=${quality.missingCitationCount}`,
    ],
    nextRecommendation: quality.score < 55 ? "critic" : "finalize",
  };
  if (quality.score < 25) {
    throw new Error("Plan quality below threshold");
  }

  const critic: CriticOutput = {
    summary:
      Array.isArray(planningArtifact.qualityNotes) && planningArtifact.qualityNotes.length
        ? (planningArtifact.qualityNotes as string[]).join(" | ").slice(0, 2000)
        : "Single-brain planner finalized items with quality checks.",
    revisedItems: cited,
  };

  const strategy: StrategyOutput = {
    contentPillars: Array.isArray(planningArtifact.contentPillarsBreakdown)
      ? (planningArtifact.contentPillarsBreakdown as Array<Record<string, unknown>>)
          .map((x) => String(x.pillar || "").trim())
          .filter(Boolean)
          .slice(0, 8)
      : [],
    cadenceRationale: `Requested ${params.targetCount} primary posts with optional candidates for campaign flexibility.`,
    audienceIntentMap: Array.isArray(params.intake.audiences)
      ? (params.intake.audiences as unknown[]).map((x) => String(x)).slice(0, 8)
      : [],
    risks: [],
    opportunities: [],
  };

  return {
    strategy,
    draftedItems: drafted,
    critic,
    finalItems: cited,
    supervisorTrace,
    policy,
    reflection: reflectionResult,
    planningArtifact,
    finalizationSource,
    convergenceSignals: {
      noProgressTurns: consecutiveNoProgressTurns,
      fallbackUsed: finalizationSource === "fallback",
      documentReadTruncatedPendingEnd: pendingDocumentReads.size,
      readingDebtRemindersUsed: readingDebtReminderCount,
      readingDebtForceCleared,
    },
  };
}

export const executeAutonomousPlanningGraph = executeAutonomousPlanningGraphImpl;
