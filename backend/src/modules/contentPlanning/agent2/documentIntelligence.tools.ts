/**
 * Thin DynamicTool helper when you only want bindTools / legacy Tool interfaces without createAgent.
 */
import { DynamicTool } from "@langchain/core/tools";
import type { Agent2Deps } from "./deps";
import {
  runDocumentIntelligencePipeline,
  type DocumentIntelligenceInput,
} from "./documentIntelligence.pipeline";

/** JSON.stringify(DocumentIntelligenceInput) as input. */
export function createDocumentIntelligenceRunTool(deps: Agent2Deps) {
  return new DynamicTool({
    name: "run_document_intelligence_pipeline",
    description:
      "Runs the full Document Intelligence pipeline. Input is JSON: workspaceId, planId, userContext, intake (notes, urls, uploadedFileIds), optional scorerTopPercent.",
    func: async (input: string) => {
      const parsed = JSON.parse(input) as DocumentIntelligenceInput;
      const result = await runDocumentIntelligencePipeline(parsed, deps);
      return JSON.stringify({
        phase: result.phase,
        normalizeErrors: result.normalizeErrors,
        documents: result.documents.map((d) => ({
          client_ref: d.client_ref,
          globalModel: d.globalModel,
        })),
        errors: result.errors,
      });
    },
  });
}

export function createDocumentIntelligenceToolset(deps: Agent2Deps) {
  return [createDocumentIntelligenceRunTool(deps)];
}
