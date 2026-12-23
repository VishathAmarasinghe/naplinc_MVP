import type { LayoutCompilerDeps } from "../deps";
import { createSharedCatalogTools } from "../../shared/tools";
import { createGetLayoutSchemaRulesTool } from "./getLayoutSchemaRules.tool";
import { createGetPartBriefTool } from "./getPartBrief.tool";
import { createGetPatternTemplateTool } from "./getPatternTemplate.tool";
import { createResolveHandoffIconsTool } from "./resolveHandoffIcons.tool";
import { createSubmitPartLayoutTool } from "./submitPartLayout.tool";
import { createValidateLayoutDocumentTool } from "./validateLayoutDocument.tool";

/** Tools for one LLM episode per layout part (stepwise orchestrator). */
export function createLayoutPartAgentTools(deps: LayoutCompilerDeps) {
  if (!deps.runContext.currentPart) {
    throw new Error("createLayoutPartAgentTools requires runContext.currentPart");
  }

  return [
    ...createSharedCatalogTools(),
    createGetPartBriefTool(deps),
    createResolveHandoffIconsTool(deps),
    createGetLayoutSchemaRulesTool(),
    createGetPatternTemplateTool(),
    createValidateLayoutDocumentTool(deps),
    createSubmitPartLayoutTool(deps),
  ];
}

export { executeSubmitPartLayout } from "./submitPartLayout.tool";
export { executeResolveHandoffIcons, resolveIconsFromHandoff } from "./resolveHandoffIcons.tool";
export { executeValidateLayoutDocument } from "./validateLayoutDocument.tool";
