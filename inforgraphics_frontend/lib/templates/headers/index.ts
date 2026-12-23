export type {
  BuildHeaderPreviewInput,
  HeaderCatalogEntry,
  HeaderSlotKey,
  HeaderSlotPayload,
  HeaderTemplateBundle,
  HeaderTemplateCatalog,
  HeaderTemplateGroup,
  HeaderTemplateLayout,
  HeaderTemplateManifest,
  MergedArtboardDocument,
  RenderHeaderResult,
  SlotValidationResult,
} from "./types";

export { validateSlots } from "./validateSlots";
export { renderHeaderTemplate } from "./renderHeaderTemplate";
export { mergeIntoArtboard } from "./mergeIntoArtboard";
export {
  extractArtboardParts,
  extractHeaderSlots,
  extractLegacyBodyHtml,
  mergeSlotsForTemplate,
} from "./artboardDocument";
export {
  composeHeaderDocument,
  type ComposedHeaderDocument,
  type ComposeHeaderDocumentInput,
} from "./composeHeaderDocument";
export {
  buildHeaderPreviewDocument,
  clearHeaderTemplateCaches,
  loadHeaderCatalog,
  loadHeaderTemplateBundle,
  loadHeaderTemplateManifest,
  loadSharedHeaderCss,
} from "./loadHeaderTemplate";
export {
  getSampleSlotsForTemplate,
  HEADER_TEMPLATE_SAMPLE_SLOTS,
} from "./sampleSlots";
