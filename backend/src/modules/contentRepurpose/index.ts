/**
 * Content repurpose — tool executors (one file per tool, Agent2-style).
 */

export type * from "./contracts";
export type { RepurposeDeps } from "./deps";
export { createDefaultRepurposeDeps } from "./repurposeDeps.factory";

export { executeFileOutline } from "./tools/fileOutline.tool";
export { executeRepurposeKnowledgeRetriever } from "./tools/knowledgeRetriever.tool";
export { executeRepurposeDeepReader } from "./tools/deepReader.tool";
export { executeRepurposeChunkWindowReader } from "./tools/chunkWindowReader.tool";
export { executeRepurposeChunkSummarizer } from "./tools/chunkSummarizer.tool";
export { executeSessionFilesOverview } from "./tools/sessionFilesOverview.tool";

export {
  createRepurposeFileAnalystAgent,
  invokeRepurposeFileAnalystAgent,
  extractFileUnderstandingFromMessages,
  submitFileUnderstandingSchema,
} from "./agents/repurposeFileAnalyst.agent";
export type {
  CreateRepurposeFileAnalystAgentParams,
  RepurposeFileAnalystAgent,
} from "./agents/repurposeFileAnalyst.agent";

export {
  createRepurposeChatAgent,
  invokeRepurposeChatAgent,
} from "./agents/repurposeChat.agent";
export type { RepurposeChatAgent } from "./agents/repurposeChat.agent";

export { mergeSessionUnderstanding } from "./intelligence/mergeSessionUnderstanding";
