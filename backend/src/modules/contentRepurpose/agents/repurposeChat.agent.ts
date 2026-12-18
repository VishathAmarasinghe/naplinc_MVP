import { HumanMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import { ChatOpenAI } from "@langchain/openai";
import { createAgent, tool, toolCallLimitMiddleware } from "langchain";
import { z } from "zod";
import { config } from "../../../shared/config";
import type { RepurposeDeps } from "../deps";
import { createDefaultRepurposeDeps } from "../repurposeDeps.factory";
import { aiMessageText, messageType } from "../../contentPlanning/agent2/lib/assistantJsonRecovery";
import {
  buildRepurposeChatSystemPrompt,
  REPURPOSE_TOOL_DESC_READ_CHUNK_WINDOW,
  REPURPOSE_TOOL_DESC_READ_SECTION,
  REPURPOSE_TOOL_DESC_RETRIEVE_IN_SESSION,
  REPURPOSE_TOOL_DESC_SESSION_FILES_OVERVIEW,
} from "../prompts/repurposePrompts";
import { executeSessionFilesOverview } from "../tools/sessionFilesOverview.tool";
import { executeRepurposeKnowledgeRetriever } from "../tools/knowledgeRetriever.tool";
import { executeRepurposeDeepReader } from "../tools/deepReader.tool";
import { executeRepurposeChunkWindowReader } from "../tools/chunkWindowReader.tool";

const retrieveSchema = z.object({
  query: z.string().min(1),
  top_k: z.number().int().min(1).max(12).optional().default(6),
  file_id: z.string().optional(),
  min_similarity: z.number().min(0).max(1).optional(),
});

const readSectionSchema = z.object({
  file_id: z.string().min(1),
  selector: z.discriminatedUnion("type", [
    z.object({ type: z.literal("section_key"), section_key: z.string().min(1) }),
    z.object({
      type: z.literal("title_contains"),
      substring: z.string().min(1),
      case_insensitive: z.boolean().optional(),
    }),
  ]),
  max_chars: z.number().int().min(2000).max(50_000).optional(),
});

const readChunkWindowSchema = z.object({
  file_id: z.string().min(1),
  chunk_index_from: z.number().int().min(0),
  chunk_index_to: z.number().int().min(0),
  max_chars: z.number().int().min(2000).max(50_000).optional(),
});

export type CreateRepurposeChatAgentParams = {
  deps?: RepurposeDeps;
  workspaceId: string;
  sessionId: string;
  understandingSummary?: string | null;
  model?: string;
  temperature?: number;
};

export function createRepurposeChatAgent(params: CreateRepurposeChatAgentParams) {
  const deps = params.deps ?? createDefaultRepurposeDeps();
  const workspaceId = params.workspaceId;
  const sessionId = params.sessionId;

  const systemPrompt = buildRepurposeChatSystemPrompt({
    workspaceId,
    sessionId,
    understandingSummary: params.understandingSummary,
  });

  const get_session_files_overview = tool(
    async () => {
      const out = await executeSessionFilesOverview(
        { workspace_id: workspaceId, session_id: sessionId },
        deps
      );
      return JSON.stringify(out);
    },
    {
      name: "get_session_files_overview",
      description: REPURPOSE_TOOL_DESC_SESSION_FILES_OVERVIEW,
      schema: z.object({}),
    }
  );

  const retrieve_in_session = tool(
    async (args: z.infer<typeof retrieveSchema>) => {
      const out = await executeRepurposeKnowledgeRetriever(
        {
          workspace_id: workspaceId,
          session_id: sessionId,
          query: args.query,
          top_k: args.top_k,
          file_id: args.file_id,
          options: { min_similarity: args.min_similarity ?? 0.05, include_summary: true },
        },
        deps
      );
      return JSON.stringify(out);
    },
    {
      name: "retrieve_in_session",
      description: REPURPOSE_TOOL_DESC_RETRIEVE_IN_SESSION,
      schema: retrieveSchema,
    }
  );

  const read_section = tool(
    async (args: z.infer<typeof readSectionSchema>) => {
      const selector =
        args.selector.type === "section_key"
          ? { type: "section_key" as const, section_key: args.selector.section_key }
          : {
              type: "title_contains" as const,
              substring: args.selector.substring,
              case_insensitive: args.selector.case_insensitive,
            };
      const out = await executeRepurposeDeepReader(
        {
          workspace_id: workspaceId,
          session_id: sessionId,
          file_id: args.file_id,
          selector,
          options: args.max_chars ? { max_chars: args.max_chars } : undefined,
        },
        deps
      );
      return JSON.stringify(out);
    },
    {
      name: "read_section",
      description: REPURPOSE_TOOL_DESC_READ_SECTION,
      schema: readSectionSchema,
    }
  );

  const read_chunk_window = tool(
    async (args: z.infer<typeof readChunkWindowSchema>) => {
      const out = await executeRepurposeChunkWindowReader(
        {
          workspace_id: workspaceId,
          session_id: sessionId,
          file_id: args.file_id,
          chunk_index_from: args.chunk_index_from,
          chunk_index_to: args.chunk_index_to,
          options: args.max_chars ? { max_chars: args.max_chars } : undefined,
        },
        deps
      );
      return JSON.stringify(out);
    },
    {
      name: "read_chunk_window",
      description: REPURPOSE_TOOL_DESC_READ_CHUNK_WINDOW,
      schema: readChunkWindowSchema,
    }
  );

  const model = new ChatOpenAI({
    model: params.model ?? config.llm.largeModel,
    temperature: params.temperature ?? 0.35,
    apiKey: config.openai.apiKey,
    modelKwargs: { parallel_tool_calls: false },
  });

  return createAgent({
    model,
    tools: [get_session_files_overview, retrieve_in_session, read_section, read_chunk_window],
    systemPrompt,
    middleware: [
      toolCallLimitMiddleware({
        threadLimit: config.contentRepurpose.chatToolRunLimit,
        runLimit: config.contentRepurpose.chatToolRunLimit,
        exitBehavior: "end",
      }),
    ],
  });
}

export type RepurposeChatAgent = ReturnType<typeof createRepurposeChatAgent>;

export type InvokeRepurposeChatOptions = {
  userMessage: string;
  signal?: AbortSignal;
  recursionLimit?: number;
};

export type InvokeRepurposeChatResult = {
  reply: string;
  messages: BaseMessage[];
  citationChunkIds: string[];
};

function extractCitationIdsFromMessages(messages: BaseMessage[]): string[] {
  const ids = new Set<string>();
  for (const m of messages) {
    if (messageType(m) !== "tool") continue;
    const raw =
      typeof m.content === "string" ? m.content : JSON.stringify((m as { content: unknown }).content);
    try {
      const o = JSON.parse(raw) as { hits?: { chunk_id?: string }[] };
      if (Array.isArray(o.hits)) {
        for (const h of o.hits) {
          if (h.chunk_id) ids.add(h.chunk_id);
        }
      }
    } catch {
      /* ignore */
    }
  }
  return [...ids].slice(0, 12);
}

export async function invokeRepurposeChatAgent(
  agent: RepurposeChatAgent,
  options: InvokeRepurposeChatOptions
): Promise<InvokeRepurposeChatResult> {
  const state = await agent.invoke(
    { messages: [new HumanMessage(options.userMessage)] },
    {
      signal: options.signal,
      recursionLimit: options.recursionLimit ?? config.contentRepurpose.chatRecursionLimit,
    }
  );
  const messages = (state as { messages?: BaseMessage[] }).messages ?? [];
  let reply = "";
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (messageType(m) === "ai") {
      reply = aiMessageText(m).trim();
      break;
    }
  }
  return {
    reply: reply || "I could not generate a response. Please try rephrasing your question.",
    messages,
    citationChunkIds: extractCitationIdsFromMessages(messages),
  };
}
