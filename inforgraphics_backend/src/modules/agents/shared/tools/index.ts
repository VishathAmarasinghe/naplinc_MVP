import { createFilterSvgDiagramsTool } from "./filterSvgDiagrams.tool";
import { createGetCanvasContextTool } from "./getCanvasContext.tool";
import { createListCardTemplatesTool } from "./listCardTemplates.tool";
import { createListFooterTemplatesTool } from "./listFooterTemplates.tool";
import { createListHeaderTemplatesTool } from "./listHeaderTemplates.tool";
import { createListHtmlDiagramTemplatesTool } from "./listHtmlDiagramTemplates.tool";

/** Phase R0 — canvas + read-only template catalogs (shared by Agent 1 & 2). */
export function createSharedCatalogTools() {
  return [
    createGetCanvasContextTool(),
    createListHeaderTemplatesTool(),
    createListFooterTemplatesTool(),
    createListCardTemplatesTool(),
    createListHtmlDiagramTemplatesTool(),
    createFilterSvgDiagramsTool(),
  ];
}

export { executeGetCanvasContext } from "./getCanvasContext.tool";
export { executeListHeaderTemplates } from "./listHeaderTemplates.tool";
export { executeListFooterTemplates } from "./listFooterTemplates.tool";
export { executeListCardTemplates } from "./listCardTemplates.tool";
export { executeListHtmlDiagramTemplates } from "./listHtmlDiagramTemplates.tool";
export { executeFilterSvgDiagrams } from "./filterSvgDiagrams.tool";
