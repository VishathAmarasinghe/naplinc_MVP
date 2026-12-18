/**
 * Document Intelligence agent — LangChain `createAgent` + `tool()` wrapping the DIA pipeline.
 * Orchestration with LangGraph can be added later at a higher level.
 */
import { ChatOpenAI } from "@langchain/openai";
import { createAgent, tool } from "langchain";
import { z } from "zod";
import { config } from "../../../shared/config";
import type { Agent2Deps } from "./deps";
import { createDefaultAgent2Deps } from "./llm";
import {
  runDocumentIntelligencePipeline,
  type DocumentIntelligenceInput,
} from "./documentIntelligence.pipeline";
import {
  DOCUMENT_INTELLIGENCE_AGENT_SYSTEM,
  DOCUMENT_INTELLIGENCE_PIPELINE_TOOL_DESCRIPTION,
} from "./prompts";

const pipelineInputSchema = z.object({
  workspaceId: z.string().describe("Workspace id for scoping and future persistence"),
  planId: z.string().describe("Content plan id"),
  userContext: z
    .object({
      topic: z.string().nullable().optional(),
      goal: z.string().nullable().optional(),
      audience: z.string().nullable().optional(),
      query: z.string().nullable().optional(),
    })
    .describe("Pooled user intent for chunk scoring and summarization focus"),
  intake: z
    .object({
      topic: z.string().nullable().optional(),
      goal: z.string().nullable().optional(),
      notes: z.string(),
      urls: z.array(z.string()),
      uploadedFileIds: z.array(z.string()),
    })
    .describe("Same shape as source normalization: notes, urls, upload asset ids"),
  scorerTopPercent: z.number().min(0.05).max(0.95).optional().describe("Fraction of chunks to summarize (default 0.35)"),
});

export function createDocumentIntelligenceAgent(params?: {
  deps?: Agent2Deps;
  /** Defaults to config.llm.smallModel */
  model?: string;
  temperature?: number;
}) {
  const deps = params?.deps ?? createDefaultAgent2Deps();

  const runPipelineTool = tool(
    async (args: z.infer<typeof pipelineInputSchema>) => {
      const input: DocumentIntelligenceInput = {
        workspaceId: args.workspaceId,
        planId: args.planId,
        userContext: args.userContext,
        intake: args.intake,
        scorerTopPercent: args.scorerTopPercent,
      };
      const result = await runDocumentIntelligencePipeline(input, deps);
      return JSON.stringify({
        phase: result.phase,
        normalizeErrors: result.normalizeErrors,
        documents: result.documents.map((d) => ({
          client_ref: d.client_ref,
          source_type: d.source_type,
          globalModel: d.globalModel,
          scorer: d.scorer
            ? {
                selected_chunk_ids: d.scorer.selected_chunk_ids,
                selection_reason: d.scorer.selection_reason,
              }
            : undefined,
        })),
        errors: result.errors,
      });
    },
    {
      name: "run_document_intelligence_pipeline",
      description: DOCUMENT_INTELLIGENCE_PIPELINE_TOOL_DESCRIPTION,
      schema: pipelineInputSchema,
    }
  );

  const model = new ChatOpenAI({
    model: params?.model ?? config.llm.smallModel,
    temperature: params?.temperature ?? 0.2,
    apiKey: config.openai.apiKey,
  });

  return createAgent({
    model,
    tools: [runPipelineTool],
    systemPrompt: DOCUMENT_INTELLIGENCE_AGENT_SYSTEM,
  });
}
