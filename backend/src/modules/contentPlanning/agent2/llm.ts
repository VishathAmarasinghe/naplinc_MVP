import OpenAI from "openai";
import { config } from "../../../shared/config";
import type { Agent2Deps } from "./deps";
import prisma from "../../../shared/database/prisma";
import { embedTextsWithRetry } from "../contentPlanning.embedding";

export class Agent2OpenAINotConfiguredError extends Error {
  constructor() {
    super("OPENAI_NOT_CONFIGURED");
    this.name = "Agent2OpenAINotConfiguredError";
  }
}

function getOpenAI(): OpenAI {
  const key = config.openai.apiKey;
  if (!key) throw new Agent2OpenAINotConfiguredError();
  return new OpenAI({ apiKey: key });
}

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
        const client = getOpenAI();
        const res = await client.chat.completions.create({
          model: args.model,
          temperature: args.temperature ?? 0.4,
          response_format: args.response_format,
          messages: args.messages,
        });
        const choice = res.choices[0];
        return {
          content: choice?.message?.content ?? "",
          model: res.model || args.model,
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

/** Prefer config.llm.smallModel for summarization-style calls. */
export function agent2SummaryModel(): string {
  return config.llm.smallModel;
}

/** Larger model for global synthesizer if desired. */
export function agent2LargeModel(): string {
  return config.llm.largeModel;
}
