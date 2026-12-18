import type { PrismaClient } from "@prisma/client";

/** Minimal LLM surface for summarizer / aggregator / synthesizer / format_decision. */
export type Agent2Llm = {
  completeChat: (args: {
    model: string;
    messages: { role: "system" | "user" | "assistant"; content: string }[];
    temperature?: number;
    response_format?: { type: "json_object" };
  }) => Promise<{ content: string; model: string; finish_reason: string | null }>;
};

export type Agent2Deps = {
  prisma: PrismaClient;
  embedTexts: (texts: string[]) => Promise<number[][]>;
  llm: Agent2Llm;
  embeddingModel: string;
  embeddingVersion: string;
};
