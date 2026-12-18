/**
 * Content Generator Agent — LangChain `createAgent` + tools:
 * retrieve_plan_knowledge, decide_post_format, submit_post_plan.
 * @see docs/Content_planner_architecture.txt §6
 */
import { HumanMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import { ChatOpenAI } from "@langchain/openai";
import { createAgent, tool } from "langchain";
import { z } from "zod";
import { config } from "../../../shared/config";
import type { ContentGeneratorOutput, StrategyPlannerOutput } from "./contracts";
import {
  LINKEDIN_POST_FORMAT_TYPES,
  linkedInPostFormatTypeSchema,
  submitPostPlanSchema,
} from "./postPlan.schema";
import type { Agent2Deps } from "./deps";
import { createDefaultAgent2Deps } from "./llm";
import {
  buildContentGeneratorAgentSystemPrompt,
  type ContentGeneratorPromptContext,
} from "./prompts";
import { extractBalancedJsonObject, messageType, aiMessageText } from "./lib/assistantJsonRecovery";
import { executeFormatDecision } from "./tools/formatDecision.tool";
import { executeKnowledgeRetriever } from "./tools/knowledgeRetriever.tool";

const retrieveInputSchema = z.object({
  query: z.string().min(1).describe("Blend strategy pillar, hook angle, audience for chunk search"),
  top_k: z.number().int().min(1).max(50).optional().default(5),
  document_ids: z.array(z.string()).optional(),
  min_similarity: z.number().min(0).max(1).optional(),
});

const formatDecisionToolSchema = z.object({
  working_title: z.string().optional().describe("Candidate post title for format scoring"),
  angle: z.string().optional().describe("Post angle or thesis"),
  pillar: z.string().optional().describe("Which strategy pillar this post maps to"),
  prefer_llm: z.boolean().optional().describe("Use LLM for format decision (default false = rule-based)"),
  allowed_formats: z
    .array(linkedInPostFormatTypeSchema)
    .optional()
    .describe("Subset of LinkedIn formats to consider (default = all)"),
});

export type CreateContentGeneratorAgentParams = {
  deps?: Agent2Deps;
  workspaceId: string;
  planId: string;
  strategy: StrategyPlannerOutput;
  user?: {
    audience?: string | null;
    topic?: string | null;
  };
  /** Optional blob from upstream orchestrator (e.g. strategy-phase retrieval snapshot). */
  retrievedContextSnapshot?: unknown;
  model?: string;
  temperature?: number;
};

function buildPromptContext(params: CreateContentGeneratorAgentParams): ContentGeneratorPromptContext {
  return {
    workspaceId: params.workspaceId,
    planId: params.planId,
    strategy: params.strategy,
    audience: params.user?.audience,
    topic: params.user?.topic,
    retrievedContextSnapshot: params.retrievedContextSnapshot,
  };
}

/**
 * LangChain ReAct agent: retrieval + hybrid format decision + structured post plan submit.
 */
export function createContentGeneratorAgent(params: CreateContentGeneratorAgentParams) {
  const deps = params.deps ?? createDefaultAgent2Deps();
  const workspaceId = params.workspaceId;
  const planId = params.planId;
  const strategy = params.strategy;
  const audience = params.user?.audience ?? null;

  const systemPrompt = buildContentGeneratorAgentSystemPrompt(buildPromptContext(params));

  const retrievePlanKnowledge = tool(
    async (args: z.infer<typeof retrieveInputSchema>) => {
      const out = await executeKnowledgeRetriever(
        {
          workspace_id: workspaceId,
          plan_id: planId,
          query: args.query,
          top_k: args.top_k ?? 5,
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
        "Vector search over plan chunks for evidence to ground post angles and hooks. Use targeted queries per post idea.",
      schema: retrieveInputSchema,
    }
  );

  const decidePostFormat = tool(
    async (args: z.infer<typeof formatDecisionToolSchema>) => {
      const out = await executeFormatDecision(
        {
          workspace_id: workspaceId,
          plan_id: planId,
          post_seed: {
            working_title: args.working_title ?? null,
            angle: args.angle ?? null,
            pillar: args.pillar ?? null,
          },
          strategy_context: {
            tone: strategy.tone,
            narrative_arc: strategy.narrative_arc,
            content_pillars: strategy.content_pillars,
          },
          audience,
          options: {
            allowed_formats: args.allowed_formats ?? [...LINKEDIN_POST_FORMAT_TYPES],
            prefer_llm: args.prefer_llm ?? false,
          },
        },
        { llm: deps.llm }
      );
      return JSON.stringify(out);
    },
    {
      name: "decide_post_format",
      description:
        "Recommend LinkedIn delivery format (TEXT, IMAGE, MULTI_IMAGE, CAROUSEL, VIDEO, ARTICLE, DOCUMENT, QUESTION, POLL) from title/angle/pillar + strategy. Call per candidate post when unsure; use rule-based unless prefer_llm.",
      schema: formatDecisionToolSchema,
    }
  );

  const submitPostPlan = tool(
    async (args: z.infer<typeof submitPostPlanSchema>) => {
      const parsed = submitPostPlanSchema.parse(args);
      const payload: ContentGeneratorOutput = { posts: parsed.posts };
      return JSON.stringify({ ok: true, post_plan: payload });
    },
    {
      name: "submit_post_plan",
      description:
        "Submit the full LinkedIn post plan once. Per post: top-level why_this_format (string), knowledge_used (string[]), format_spec, design_spec (free-form JSON object for visual/design intent — any keys and nesting, not restricted to preset components), cta, plus strategy fields. why_this_format and knowledge_used must be post-level siblings, NOT inside design_spec. LinkedIn types: TEXT, IMAGE, MULTI_IMAGE, CAROUSEL, VIDEO, ARTICLE, DOCUMENT, QUESTION, POLL.",
      schema: submitPostPlanSchema,
    }
  );

  const model = new ChatOpenAI({
    model: params.model ?? config.llm.largeModel,
    temperature: params.temperature ?? 0.35,
    apiKey: config.openai.apiKey,
    modelKwargs: { parallel_tool_calls: false },
  });

  // TS2589: createAgent's InferAgentTools over `submitPostPlanSchema` (deep postItem) exceeds tsc's depth.
  // @ts-expect-error TS2589
  return createAgent({
    model,
    tools: [retrievePlanKnowledge, decidePostFormat, submitPostPlan],
    systemPrompt,
  });
}

export type ContentGeneratorAgent = ReturnType<typeof createContentGeneratorAgent>;

function toolMessageName(m: BaseMessage & { name?: string }): string | undefined {
  if (typeof m.name === "string" && m.name) return m.name;
  const ak = (m as { additional_kwargs?: { name?: string } }).additional_kwargs;
  return typeof ak?.name === "string" ? ak.name : undefined;
}

/**
 * When the model prints the post plan JSON in the assistant message instead of calling
 * submit_post_plan, recover and validate (best-effort).
 */
export function tryParsePostPlanFromAssistantText(raw: string): ContentGeneratorOutput | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const candidates: string[] = [];
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) candidates.push(fence[1].trim());
  candidates.push(trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim());

  const tryParseSlice = (slice: string): ContentGeneratorOutput | null => {
    try {
      const o = JSON.parse(slice) as Record<string, unknown>;
      if (o?.post_plan && typeof o.post_plan === "object") {
        const inner = o.post_plan as Record<string, unknown>;
        if (Array.isArray(inner.posts)) {
          return submitPostPlanSchema.parse(inner);
        }
      }
      if (Array.isArray(o?.posts)) {
        return submitPostPlanSchema.parse(o);
      }
    } catch {
      /* invalid */
    }
    return null;
  };

  const anchoredStart = (text: string): number => {
    const m = text.match(/\{\s*"posts"\s*:/);
    return m?.index ?? -1;
  };

  for (const c of candidates) {
    if (!c) continue;
    const direct = tryParseSlice(c);
    if (direct) return direct;
    let start = anchoredStart(c);
    if (start === -1) start = c.indexOf("{");
    if (start === -1) continue;
    const balanced = extractBalancedJsonObject(c, start);
    if (balanced) {
      const parsed = tryParseSlice(balanced);
      if (parsed) return parsed;
    }
  }
  return null;
}

/** Parses `submit_post_plan` tool result from agent messages. */
export function extractPostPlanFromMessages(messages: BaseMessage[]): ContentGeneratorOutput | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i] as BaseMessage & { name?: string };
    if (messageType(m) !== "tool") continue;
    const n = toolMessageName(m);
    if (n && n !== "submit_post_plan") continue;

    const raw =
      typeof m.content === "string" ? m.content : JSON.stringify((m as { content: unknown }).content);
    try {
      const o = JSON.parse(raw) as {
        ok?: boolean;
        post_plan?: ContentGeneratorOutput;
      };
      if (o?.ok === true && o?.post_plan?.posts?.length) {
        return submitPostPlanSchema.parse(o.post_plan);
      }
    } catch {
      /* continue */
    }
  }

  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (messageType(m) !== "ai") continue;
    const recovered = tryParsePostPlanFromAssistantText(aiMessageText(m));
    if (recovered) return recovered;
  }

  return null;
}

export type InvokeContentGeneratorOptions = {
  task?: string;
  signal?: AbortSignal;
  recursionLimit?: number;
};

export type InvokeContentGeneratorResult = {
  postPlan: ContentGeneratorOutput | null;
  messages: BaseMessage[];
};

export async function invokeContentGeneratorAgent(
  agent: ContentGeneratorAgent,
  options?: InvokeContentGeneratorOptions
): Promise<InvokeContentGeneratorResult> {
  const defaultTask = `Generate the LinkedIn post plan: retrieve per pillar/angle first; use decide_post_format when choosing among TEXT / IMAGE / MULTI_IMAGE / CAROUSEL / VIDEO / ARTICLE / DOCUMENT / QUESTION / POLL; enforce format diversity across the batch (do not make every post TEXT); then submit_post_plan once (required — do not paste the plan as raw JSON only in your assistant message).`;
  const state = await agent.invoke(
    { messages: [new HumanMessage(options?.task ?? defaultTask)] },
    {
      signal: options?.signal,
      recursionLimit: options?.recursionLimit ?? 56,
    }
  );
  const messages = (state as { messages?: BaseMessage[] }).messages ?? [];
  return {
    postPlan: extractPostPlanFromMessages(messages),
    messages,
  };
}

export { submitPostPlanSchema, postItemSchema } from "./postPlan.schema";
