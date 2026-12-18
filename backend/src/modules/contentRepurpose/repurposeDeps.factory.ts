import prisma from "../../shared/database/prisma";
import { config } from "../../shared/config";
import { embedTextsWithRetry } from "../contentPlanning/contentPlanning.embedding";
import { createDefaultAgent2Deps } from "../contentPlanning/agent2/llm";
import type { RepurposeDeps } from "./deps";

export function createDefaultRepurposeDeps(): RepurposeDeps {
  const agent2 = createDefaultAgent2Deps();
  return {
    prisma,
    embedTexts: (texts) => embedTextsWithRetry(texts, 2),
    llm: agent2.llm,
    embeddingModel: config.openai.embeddingModel,
    embeddingVersion: config.contentPlanning.embeddingVersion,
  };
}
