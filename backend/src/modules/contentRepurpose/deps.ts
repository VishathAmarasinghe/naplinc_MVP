import type { PrismaClient } from "@prisma/client";
import type { Agent2Llm } from "../contentPlanning/agent2/deps";

export type RepurposeDeps = {
  prisma: PrismaClient;
  embedTexts: (texts: string[]) => Promise<number[][]>;
  llm: Agent2Llm;
  embeddingModel: string;
  embeddingVersion: string;
};
