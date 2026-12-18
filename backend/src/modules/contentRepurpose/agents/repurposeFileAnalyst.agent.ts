import { HumanMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import { ChatOpenAI } from "@langchain/openai";
import { createAgent, tool, toolCallLimitMiddleware } from "langchain";
import { z } from "zod";
import { config } from "../../../shared/config";
import type { FileUnderstanding } from "../contentRepurpose.types";
import { normalizeUnderstandingPoints } from "../intelligence/understandingPoints";
import type { RepurposeDeps } from "../deps";
import { createDefaultRepurposeDeps } from "../repurposeDeps.factory";
import {
  extractBalancedJsonObject,
  messageType,
  aiMessageText,
} from "../../contentPlanning/agent2/lib/assistantJsonRecovery";
import {
  buildRepurposeFileAnalystSystemPrompt,
  DEFAULT_FILE_ANALYST_TASK,
  REPURPOSE_TOOL_DESC_GET_FILE_OUTLINE,
  REPURPOSE_TOOL_DESC_READ_CHUNK_WINDOW,
  REPURPOSE_TOOL_DESC_READ_SECTION,
  REPURPOSE_TOOL_DESC_RETRIEVE_IN_FILE,
  REPURPOSE_TOOL_DESC_SUBMIT_FILE_UNDERSTANDING,
  REPURPOSE_TOOL_DESC_SUMMARIZE_CHUNKS,
} from "../prompts/repurposePrompts";
import { executeFileOutline } from "../tools/fileOutline.tool";
import { executeRepurposeKnowledgeRetriever } from "../tools/knowledgeRetriever.tool";
import { executeRepurposeDeepReader } from "../tools/deepReader.tool";
import { executeRepurposeChunkWindowReader } from "../tools/chunkWindowReader.tool";
import { executeRepurposeChunkSummarizer } from "../tools/chunkSummarizer.tool";

const understandingPointInputSchema = z.union([
  z.string().min(1),
  z.object({
    topic: z.string().min(1),
    description: z.string().optional().default(""),
  }),
]);

export const submitFileUnderstandingSchema = z.object({
  summary: z.string().min(1),
  themes: z.array(understandingPointInputSchema).min(1).max(8),
  insights: z.array(understandingPointInputSchema).min(1).max(8),
  angles: z.array(understandingPointInputSchema).min(1).max(8),
  sections_reviewed: z
    .array(
      z.object({
        heading: z.string(),
        reason: z.string(),
      })
    )
    .default([]),
  evidence_chunk_ids: z.array(z.string()).default([]),
  content_value: z.enum(["low", "medium", "high"]),
});

const retrieveInFileSchema = z.object({
  query: z.string().min(1),
  top_k: z.number().int().min(1).max(12).optional().default(6),
  min_similarity: z.number().min(0).max(1).optional(),
});

const readSectionSchema = z.object({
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
  chunk_index_from: z.number().int().min(0),
  chunk_index_to: z.number().int().min(0),
  max_chars: z.number().int().min(2000).max(50_000).optional(),
});

const summarizeChunksSchema = z.object({
  chunk_ids: z.array(z.string().min(1)).min(1).max(5),
  focus_bullets: z.array(z.string()).optional(),
});

export type CreateRepurposeFileAnalystAgentParams = {
  deps?: RepurposeDeps;
  workspaceId: string;
  sessionId: string;
  fileId: string;
  filename: string;
  repurposingIntent?: string | null;
  model?: string;
  temperature?: number;
};

export function createRepurposeFileAnalystAgent(params: CreateRepurposeFileAnalystAgentParams) {
  const deps = params.deps ?? createDefaultRepurposeDeps();
  const workspaceId = params.workspaceId;
  const sessionId = params.sessionId;
  const fileId = params.fileId;

  const systemPrompt = buildRepurposeFileAnalystSystemPrompt({
    workspaceId,
    sessionId,
    fileId,
    filename: params.filename,
    repurposingIntent: params.repurposingIntent,
  });

  const get_file_outline = tool(
    async () => {
      const out = await executeFileOutline(
        { workspace_id: workspaceId, session_id: sessionId, file_id: fileId },
        deps
      );
      return JSON.stringify(out);
    },
    {
      name: "get_file_outline",
      description: REPURPOSE_TOOL_DESC_GET_FILE_OUTLINE,
      schema: z.object({}),
    }
  );

  const retrieve_in_file = tool(
    async (args: z.infer<typeof retrieveInFileSchema>) => {
      const out = await executeRepurposeKnowledgeRetriever(
        {
          workspace_id: workspaceId,
          session_id: sessionId,
          file_id: fileId,
          query: args.query,
          top_k: args.top_k,
          options: { min_similarity: args.min_similarity ?? 0.05, include_summary: true },
        },
        deps
      );
      return JSON.stringify(out);
    },
    {
      name: "retrieve_in_file",
      description: REPURPOSE_TOOL_DESC_RETRIEVE_IN_FILE,
      schema: retrieveInFileSchema,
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
          file_id: fileId,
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
          file_id: fileId,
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

  const summarize_chunks = tool(
    async (args: z.infer<typeof summarizeChunksSchema>) => {
      const out = await executeRepurposeChunkSummarizer(
        {
          workspace_id: workspaceId,
          session_id: sessionId,
          file_id: fileId,
          chunk_ids: args.chunk_ids,
          options: args.focus_bullets?.length
            ? { focus_bullets: args.focus_bullets }
            : undefined,
        },
        deps
      );
      return JSON.stringify(out);
    },
    {
      name: "summarize_chunks",
      description: REPURPOSE_TOOL_DESC_SUMMARIZE_CHUNKS,
      schema: summarizeChunksSchema,
    }
  );

  const submit_file_understanding = tool(
    async (args: z.infer<typeof submitFileUnderstandingSchema>) => {
      const parsed = submitFileUnderstandingSchema.parse(args);
      const payload: FileUnderstanding = {
        fileId,
        filename: params.filename,
        summary: parsed.summary,
        themes: normalizeUnderstandingPoints(parsed.themes),
        insights: normalizeUnderstandingPoints(parsed.insights),
        angles: normalizeUnderstandingPoints(parsed.angles),
        sectionsReviewed: parsed.sections_reviewed,
        evidenceChunkIds: parsed.evidence_chunk_ids,
        contentValue: parsed.content_value,
      };
      return JSON.stringify({ ok: true, understanding: payload });
    },
    {
      name: "submit_file_understanding",
      description: REPURPOSE_TOOL_DESC_SUBMIT_FILE_UNDERSTANDING,
      schema: submitFileUnderstandingSchema,
    }
  );

  const model = new ChatOpenAI({
    model: params.model ?? config.llm.largeModel,
    temperature: params.temperature ?? 0.3,
    apiKey: config.openai.apiKey,
    modelKwargs: { parallel_tool_calls: false },
  });

  return createAgent({
    model,
    tools: [
      get_file_outline,
      retrieve_in_file,
      read_section,
      read_chunk_window,
      summarize_chunks,
      submit_file_understanding,
    ],
    systemPrompt,
    middleware: [
      toolCallLimitMiddleware({
        threadLimit: config.contentRepurpose.fileAnalystToolRunLimit,
        runLimit: config.contentRepurpose.fileAnalystToolRunLimit,
        exitBehavior: "end",
      }),
    ],
  });
}

export type RepurposeFileAnalystAgent = ReturnType<typeof createRepurposeFileAnalystAgent>;

function toolMessageName(m: BaseMessage & { name?: string }): string | undefined {
  if (typeof m.name === "string" && m.name) return m.name;
  const ak = (m as { additional_kwargs?: { name?: string } }).additional_kwargs;
  return typeof ak?.name === "string" ? ak.name : undefined;
}

export function tryParseFileUnderstandingFromAssistantText(raw: string): FileUnderstanding | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const tryParse = (slice: string): FileUnderstanding | null => {
    try {
      const o = JSON.parse(slice) as Record<string, unknown>;
      if (o?.understanding && typeof o.understanding === "object") {
        const u = o.understanding as Record<string, unknown>;
        if (typeof u.summary === "string" && u.summary.trim()) {
          return {
            fileId: String(u.fileId || ""),
            filename: String(u.filename || ""),
            summary: String(u.summary),
            themes: normalizeUnderstandingPoints(u.themes),
            insights: normalizeUnderstandingPoints(u.insights),
            angles: normalizeUnderstandingPoints(u.angles),
            sectionsReviewed: Array.isArray(u.sectionsReviewed)
              ? (u.sectionsReviewed as FileUnderstanding["sectionsReviewed"])
              : [],
            evidenceChunkIds: Array.isArray(u.evidenceChunkIds)
              ? (u.evidenceChunkIds as string[])
              : [],
            contentValue:
              u.contentValue === "low" || u.contentValue === "high"
                ? u.contentValue
                : "medium",
          };
        }
      }
      const inner = submitFileUnderstandingSchema.safeParse(o);
      if (inner.success) {
        return {
          fileId: "",
          filename: "",
          summary: inner.data.summary,
          themes: normalizeUnderstandingPoints(inner.data.themes),
          insights: normalizeUnderstandingPoints(inner.data.insights),
          angles: normalizeUnderstandingPoints(inner.data.angles),
          sectionsReviewed: inner.data.sections_reviewed,
          evidenceChunkIds: inner.data.evidence_chunk_ids,
          contentValue: inner.data.content_value,
        };
      }
    } catch {
      /* invalid */
    }
    return null;
  };

  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) {
    const p = tryParse(fence[1].trim());
    if (p) return p;
  }
  const balanced = extractBalancedJsonObject(trimmed, trimmed.indexOf("{"));
  if (balanced) {
    const p = tryParse(balanced);
    if (p) return p;
  }
  return tryParse(trimmed);
}

export function extractFileUnderstandingFromMessages(
  messages: BaseMessage[],
  fileId: string,
  filename: string
): FileUnderstanding | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i] as BaseMessage & { name?: string };
    if (messageType(m) !== "tool") continue;
    const n = toolMessageName(m);
    if (n && n !== "submit_file_understanding") continue;
    const raw =
      typeof m.content === "string" ? m.content : JSON.stringify((m as { content: unknown }).content);
    try {
      const o = JSON.parse(raw) as { ok?: boolean; understanding?: FileUnderstanding };
      if (o?.ok === true && o?.understanding?.summary) {
        return {
          ...o.understanding,
          fileId: o.understanding.fileId || fileId,
          filename: o.understanding.filename || filename,
        };
      }
    } catch {
      /* continue */
    }
  }

  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (messageType(m) !== "ai") continue;
    const recovered = tryParseFileUnderstandingFromAssistantText(aiMessageText(m));
    if (recovered) {
      return { ...recovered, fileId: recovered.fileId || fileId, filename: recovered.filename || filename };
    }
  }

  return null;
}

export type InvokeRepurposeFileAnalystOptions = {
  task?: string;
  signal?: AbortSignal;
  recursionLimit?: number;
};

export type InvokeRepurposeFileAnalystResult = {
  understanding: FileUnderstanding | null;
  messages: BaseMessage[];
};

export async function invokeRepurposeFileAnalystAgent(
  agent: RepurposeFileAnalystAgent,
  fileId: string,
  filename: string,
  options?: InvokeRepurposeFileAnalystOptions
): Promise<InvokeRepurposeFileAnalystResult> {
  const state = await agent.invoke(
    {
      messages: [new HumanMessage(options?.task ?? DEFAULT_FILE_ANALYST_TASK)],
    },
    {
      signal: options?.signal,
      recursionLimit:
        options?.recursionLimit ?? config.contentRepurpose.fileAnalystRecursionLimit,
    }
  );
  const messages = (state as { messages?: BaseMessage[] }).messages ?? [];
  return {
    understanding: extractFileUnderstandingFromMessages(messages, fileId, filename),
    messages,
  };
}
