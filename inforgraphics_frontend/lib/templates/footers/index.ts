export type {
  BuildFooterPreviewInput,
  FooterCatalogEntry,
  FooterClosureIntent,
  FooterSelectionHints,
  FooterSlotKey,
  FooterSlotPayload,
  FooterTemplateBundle,
  FooterTemplateCatalog,
  FooterTemplateGroup,
  FooterTemplateLayout,
  FooterTemplateManifest,
  FilterFootersInput,
  FilterFootersResult,
  InfographicCompositionInput,
  MergedArtboardDocument,
  RenderFooterResult,
  SlotValidationResult,
} from "./types";

export { validateSlots } from "./validateSlots";
export { renderFooterTemplate } from "./renderFooterTemplate";
export { mergeIntoArtboard } from "./mergeIntoArtboard";
export {
  extractFooterHtml,
  extractFooterSlots,
  mergeSlotsForTemplate,
} from "./artboardDocument";
export {
  composeFooterDocument,
  type ComposedFooterDocument,
  type ComposeFooterDocumentInput,
} from "./composeFooterDocument";
export {
  composeInfographicDocument,
  type ComposedInfographicDocument,
} from "./composeInfographicDocument";
export { filterFooters, INTENT_TAGS } from "./filterFooters";
export {
  buildFooterPreviewDocument,
  clearFooterTemplateCaches,
  loadFooterCatalog,
  loadFooterTemplateBundle,
  loadFooterTemplateManifest,
  loadSharedFooterCss,
} from "./loadFooterTemplate";
export {
  getSampleSlotsForTemplate,
  FOOTER_TEMPLATE_SAMPLE_SLOTS,
} from "./sampleSlots";
