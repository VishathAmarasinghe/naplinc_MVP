import type { SectionCompilerAgentDeps } from "../agent/sectionCompilerToolContext";
import { createEmitLayoutPatchTool } from "./emitLayoutPatch.tool";
import { createGetSectionTaskTool } from "./getSectionTask.tool";
import {
  createGetComponentSpecTool,
  createGetGridRulesTool,
  createGetLayoutPatternTool,
  createGetTextRoleSpecTool,
} from "./knowledgeTools";
import { createSubmitSectionLayoutTool } from "./submitSectionLayout.tool";
import { createValidateSectionLayoutTool } from "./validateSectionLayout.tool";

export function createSectionCompilerTools(deps: SectionCompilerAgentDeps) {
  return [
    createGetSectionTaskTool(deps),
    createGetLayoutPatternTool(),
    createGetComponentSpecTool(),
    createGetTextRoleSpecTool(),
    createGetGridRulesTool(),
    createEmitLayoutPatchTool(deps),
    createValidateSectionLayoutTool(deps),
    createSubmitSectionLayoutTool(deps),
  ];
}
