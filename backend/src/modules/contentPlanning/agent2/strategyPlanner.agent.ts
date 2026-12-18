/**
 * Strategy Planner Agent — LangChain `createAgent` + tools:
 * retrieve_plan_knowledge, get_document_overview, deep_read_section, submit_content_strategy.
 * @see docs/Content_planner_architecture.txt §5
 */
import { HumanMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import { ChatOpenAI } from "@langchain/openai";
import { createAgent, tool } from "langchain";
import { z } from "zod";
import { config } from "../../../shared/config";
import type { StrategyPlannerOutput } from "./contracts";
import type { Agent2Deps } from "./deps";
import { createDefaultAgent2Deps } from "./llm";
import { extractBalancedJsonObject, messageType, aiMessageText } from "./lib/assistantJsonRecovery";
import { buildStrategyPlannerAgentSystemPrompt, type StrategyPlannerPromptContext } from "./prompts";
import { executeDeepReader } from "./tools/deepReader.tool";
import { executeDocumentOverview } from "./tools/documentOverview.tool";
import { executeKnowledgeRetriever } from "./tools/knowledgeRetriever.tool";

const submitContentStrategySchema = z.object({
  content_pillars: z.array(z.string()).min(1).describe("3–7 strategic pillars"),
  audience_positioning: z.string().min(1),
  narrative_arc: z.string().min(1),
  tone: z.string().min(1),
  suggested_post_count: z.number().int().min(1).max(100),
  reasoning: z.string().min(1),
});

const retrieveInputSchema = z.object({
  query: z.string().min(1).describe("Search query; combine user goal, topic, audience for best recall"),
  top_k: z.number().int().min(1).max(50).optional().default(5),
  document_ids: z.array(z.string()).optional().describe("Restrict to these plan document ids"),
  min_similarity: z.number().min(0).max(1).optional().describe("Cosine similarity floor (default 0.05)"),
});

const overviewInputSchema = z.object({
  max_documents: z.number().int().min(1).max(100).optional().default(50),
});

const deepReadInputSchema = z.object({
  document_id: z.string().min(1),
  selector: z.discriminatedUnion("type", [
    z.object({
      type: z.literal("section_id"),
      section_id: z.string().min(1),
    }),
    z.object({
      type: z.literal("title_contains"),
      substring: z.string().min(1),
      case_insensitive: z.boolean().optional(),
    }),
  ]),
  max_chars: z.number().int().min(2000).max(50_000).optional(),
});

export type CreateStrategyPlannerAgentParams = {
  deps?: Agent2Deps;
  /** Scopes all tools to this workspace */
  workspaceId: string;
  planId: string;
  user: {
    goal: string;
    audience: string;
    topic?: string | null;
  };
  constraints?: { post_count?: number };
  documentModelsContext?: unknown;
  /** Model id; defaults to `config.llm.largeModel` */
  model?: string;
  temperature?: number;
};

function buildPromptContext(params: CreateStrategyPlannerAgentParams): StrategyPlannerPromptContext {
  return {
    workspaceId: params.workspaceId,
    planId: params.planId,
    user_goal: params.user.goal,
    audience: params.user.audience,
    topic: params.user.topic,
    suggested_post_count_hint: params.constraints?.post_count,
    documentModelsContext: params.documentModelsContext,
  };
}

/**
 * Creates a ReAct strategy planner with Prisma + embedding-backed retrieval.
 */
export function createStrategyPlannerAgent(params: CreateStrategyPlannerAgentParams) {
  const deps = params.deps ?? createDefaultAgent2Deps();
  const workspaceId = params.workspaceId;
  const planId = params.planId;
  const systemPrompt = buildStrategyPlannerAgentSystemPrompt(buildPromptContext(params));

  const retrievePlanKnowledge = tool(
    async (args: z.infer<typeof retrieveInputSchema>) => {
      const out = await executeKnowledgeRetriever(
        {
          workspace_id: workspaceId,
          plan_id: planId,
          query: args.query,
          top_k: args.top_k,
          filters: args.document_ids?.length ? { document_ids: args.document_ids } : undefined,
          options: {
            min_similarity: args.min_similarity ?? 0.05,
            include_summary: true,
          },
        },
        deps
      );
      return JSON.stringify(out);
    },
    {
      name: "retrieve_plan_knowledge",
      description:
        "Vector search over plan-scoped chunks (embeddings). Use for evidence-backed strategy decisions.",
      schema: retrieveInputSchema,
    }
  );

  const getDocumentOverview = tool(
    async (args: z.infer<typeof overviewInputSchema>) => {
      const out = await executeDocumentOverview(
        {
          workspace_id: workspaceId,
          plan_id: planId,
          options: { max_documents: args.max_documents ?? 50 },
        },
        deps
      );
      return JSON.stringify(out);
    },
    {
      name: "get_document_overview",
      description:
        "List documents in this plan with global summaries, themes, strategic_signals, and embedding stats.",
      schema: overviewInputSchema,
    }
  );

  const deepReadSection = tool(
    async (args: z.infer<typeof deepReadInputSchema>) => {
      const selector =
        args.selector.type === "section_id"
          ? { type: "section_id" as const, section_id: args.selector.section_id }
          : {
              type: "title_contains" as const,
              substring: args.selector.substring,
              case_insensitive: args.selector.case_insensitive,
            };
      const out = await executeDeepReader(
        {
          workspace_id: workspaceId,
          plan_id: planId,
          document_id: args.document_id,
          selector,
          options: args.max_chars ? { max_chars: args.max_chars } : undefined,
        },
        deps
      );
      return JSON.stringify(out);
    },
    {
      name: "deep_read_section",
      description:
        "Load full section text from stored chunks (ordered). Use sparingly when snippets are insufficient.",
      schema: deepReadInputSchema,
    }
  );

  const submitContentStrategy = tool(
    async (args: z.infer<typeof submitContentStrategySchema>) => {
      const parsed = submitContentStrategySchema.parse(args);
      const payload: StrategyPlannerOutput = {
        content_pillars: parsed.content_pillars,
        audience_positioning: parsed.audience_positioning,
        narrative_arc: parsed.narrative_arc,
        tone: parsed.tone,
        suggested_post_count: parsed.suggested_post_count,
        reasoning: parsed.reasoning,
      };
      return JSON.stringify({ ok: true, strategy: payload });
    },
    {
      name: "submit_content_strategy",
      description:
        "Submit the final LinkedIn content strategy once. Required fields: content_pillars, audience_positioning, narrative_arc, tone, suggested_post_count, reasoning.",
      schema: submitContentStrategySchema,
    }
  );

  const model = new ChatOpenAI({
    model: params.model ?? config.llm.largeModel,
    temperature: params.temperature ?? 0.3,
    apiKey: config.openai.apiKey,
    /** Reduce parallel tool fan-out; encourages sequential gather → submit. */
    modelKwargs: { parallel_tool_calls: false },
  });

  return createAgent({
    model,
    tools: [retrievePlanKnowledge, getDocumentOverview, deepReadSection, submitContentStrategy],
    systemPrompt,
  });
}

export type StrategyPlannerAgent = ReturnType<typeof createStrategyPlannerAgent>;

function toolMessageName(m: BaseMessage & { name?: string }): string | undefined {
  if (typeof m.name === "string" && m.name) return m.name;
  const ak = (m as { additional_kwargs?: { name?: string } }).additional_kwargs;
  return typeof ak?.name === "string" ? ak.name : undefined;
}

/**
 * When the model prints strategy JSON in the assistant message instead of calling
 * submit_content_strategy, recover and validate it here (best-effort).
 */
export function tryParseStrategyFromAssistantText(raw: string): StrategyPlannerOutput | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const candidates: string[] = [];
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) candidates.push(fence[1].trim());
  candidates.push(trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim());

  const tryParseStrategySlice = (slice: string): StrategyPlannerOutput | null => {
    try {
      const o = JSON.parse(slice) as Record<string, unknown>;
      if (o?.strategy && typeof o.strategy === "object") {
        const inner = o.strategy as Record<string, unknown>;
        if (Array.isArray(inner.content_pillars)) {
          return submitContentStrategySchema.parse(inner);
        }
      }
      if (Array.isArray(o?.content_pillars)) {
        return submitContentStrategySchema.parse(o);
      }
    } catch {
      /* invalid */
    }
    return null;
  };

  /** Root strategy object starts with content_pillars (schema discriminator). */
  const anchoredStart = (text: string): number => {
    const m = text.match(/\{\s*"content_pillars"\s*:/);
    return m?.index ?? -1;
  };

  for (const c of candidates) {
    if (!c) continue;
    const direct = tryParseStrategySlice(c);
    if (direct) return direct;

    let start = anchoredStart(c);
    if (start === -1) start = c.indexOf("{");
    if (start === -1) continue;
    const balanced = extractBalancedJsonObject(c, start);
    if (balanced) {
      const parsed = tryParseStrategySlice(balanced);
      if (parsed) return parsed;
    }
  }
  return null;
}

/** Parses `submit_content_strategy` tool result from final agent state. */
export function extractStrategyFromMessages(messages: BaseMessage[]): StrategyPlannerOutput | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i] as BaseMessage & { name?: string };
    const typ = messageType(m);
    if (typ !== "tool") continue;
    const n = toolMessageName(m);
    if (n && n !== "submit_content_strategy") continue;

    const raw =
      typeof m.content === "string" ? m.content : JSON.stringify((m as { content: unknown }).content);
    try {
      const o = JSON.parse(raw) as { ok?: boolean; strategy?: StrategyPlannerOutput };
      if (o?.ok === true && o?.strategy && Array.isArray(o.strategy.content_pillars)) {
        return submitContentStrategySchema.parse(o.strategy);
      }
    } catch {
      /* continue */
    }
  }

  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (messageType(m) !== "ai") continue;
    const text = aiMessageText(m);
    const recovered = tryParseStrategyFromAssistantText(text);
    if (recovered) return recovered;
  }

  return null;
}

export type InvokeStrategyPlannerOptions = {
  /** User instruction in addition to system prompt (default: run strategy workflow) */
  task?: string;
  signal?: AbortSignal;
  recursionLimit?: number;
};

export type InvokeStrategyPlannerResult = {
  strategy: StrategyPlannerOutput | null;
  messages: BaseMessage[];
};

/**
 * Runs the strategy agent once and extracts the submitted strategy if present.
 */
export async function invokeStrategyPlannerAgent(
  agent: StrategyPlannerAgent,
  options?: InvokeStrategyPlannerOptions
): Promise<InvokeStrategyPlannerResult> {
  const defaultTask = `Plan execution: use get_document_overview and/or retrieve_plan_knowledge to gather evidence; use deep_read_section only if needed; then call submit_content_strategy once with the full strategy (required — do not paste the strategy as raw JSON in your assistant message).`;
  const state = await agent.invoke(
    {
      messages: [new HumanMessage(options?.task ?? defaultTask)],
    },
    {
      signal: options?.signal,
      recursionLimit: options?.recursionLimit ?? 56,
    }
  );
  const messages = (state as { messages?: BaseMessage[] }).messages ?? [];
  return {
    strategy: extractStrategyFromMessages(messages),
    messages,
  };
}

export { submitContentStrategySchema };
