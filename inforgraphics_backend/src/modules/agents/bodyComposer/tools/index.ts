import { createSharedCatalogTools } from "../../shared/tools";
import type { BodyComposerDeps } from "../deps";
import {
  createBindCardSlotsTool,
  createBindDiagramSlotsTool,
  createPreviewCardHtmlTool,
  createPreviewFooterHtmlTool,
  createPreviewHeaderHtmlTool,
  createPreviewHtmlDiagramHtmlTool,
  createPreviewSvgDiagramHtmlTool,
  createSelectCardTemplateTool,
  createSelectFooterTemplateTool,
  createSelectHeaderTemplateTool,
  createSuggestLayoutCssTool,
} from "./templatePreviewTools";
import {
  createAssemblePostDesignFromPreviewsTool,
  createComposePostDocumentTool,
  createFinalizePostDesignTool,
  createValidateBodyHtmlTool,
} from "./finalizeAndComposeTools";

export function createBodyComposerTools(deps: BodyComposerDeps) {
  return [
    ...createSharedCatalogTools(),
    createPreviewCardHtmlTool(deps),
    createPreviewHtmlDiagramHtmlTool(deps),
    createPreviewSvgDiagramHtmlTool(deps),
    createPreviewHeaderHtmlTool(deps),
    createPreviewFooterHtmlTool(deps),
    createBindCardSlotsTool(),
    createBindDiagramSlotsTool(),
    createSelectHeaderTemplateTool(),
    createSelectFooterTemplateTool(),
    createSelectCardTemplateTool(),
    createSuggestLayoutCssTool(),
    createValidateBodyHtmlTool(deps),
    createAssemblePostDesignFromPreviewsTool(deps),
    createFinalizePostDesignTool(deps),
    createComposePostDocumentTool(deps),
  ];
}

