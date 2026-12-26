import { config } from "../../../shared/config";
import { openAiClient, OpenAINotConfiguredError, stepRequest } from "../../../shared/llm/llm";
import type { Agent2Deps } from "./deps";
import prisma from "../../../shared/database/prisma";
import { embedTextsWithRetry } from "../contentPlanning.embedding";

export { OpenAINotConfiguredError as Agent2OpenAINotConfiguredError };

function parseJsonContent(content: string): unknown {
  const trimmed = content.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(unfenced) as unknown;
}

/**
 * Default Agent2 dependencies (Prisma singleton + OpenAI embeddings + chat).
 */
export function createDefaultAgent2Deps(): Agent2Deps {
  const embeddingModel = config.openai.embeddingModel;
  const embeddingVersion = config.contentPlanning.embeddingVersion;

  return {
    prisma,
    embeddingModel,
    embeddingVersion,
    embedTexts: (texts) => embedTextsWithRetry(texts, 2),
    llm: {
      completeChat: async (args) => {
        const { params, options } = stepRequest(args.step);
        const res = await openAiClient().chat.completions.create({
          ...params,
          response_format: args.response_format,
          messages: args.messages,
        }, options);
        const choice = res.choices[0];
        return {
          content: choice?.message?.content ?? "",
          model: res.model || params.model,
          finish_reason: choice?.finish_reason ?? null,
        };
      },
    },
  };
}

/** Parse JSON object from model response text (with markdown fences). */
export function parseModelJson(content: string): unknown {
  return parseJsonContent(content);
}
