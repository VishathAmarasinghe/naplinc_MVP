import type { CanvasPreset } from "@/types/infographic";

export type FooterTemplateGroup = "A" | "B" | "C" | "D" | "E";

export type FooterTemplateStatus = "active" | "draft" | "deprecated";

export type FooterSlotKey =
  | "headline"
  | "subline"
  | "body"
  | "cta"
  | "ctaUrl"
  | "hook"
  | "linkLabel"
  | "linkUrl"
  | "followPrompt"
  | "authorName"
  | "handle"
  | "tagline"
  | "prompt"
  | "highlight"
  | "lead"
  | "metric"
  | "metric2"
  | "label"
  | "label2"
  | "proofLine"
  | "source"
  | "credit"
  | "disclaimer"
  | "badge"
  | "logo";

export type FooterSlotPayload = Partial<Record<FooterSlotKey, string>>;

export type FooterTemplateLayout = {
  structure: "stack" | "split" | "grid" | "inline";
  alignment: "start" | "center" | "end";
};

export type FooterTemplateManifest = {
  id: string;
  version: number;
  group: FooterTemplateGroup;
  name: string;
  description: string;
  status: FooterTemplateStatus;
  slots: {
    required: FooterSlotKey[];
    optional: FooterSlotKey[];
  };
  layout: FooterTemplateLayout;
  supportsPresets: CanvasPreset[];
  estimatedHeightPx: Partial<Record<CanvasPreset, number>>;
  tags: string[];
  files: {
    html: string;
    css: string;
  };
};

export type FooterClosureIntent =
  | "takeaway"
  | "conversion"
  | "follow"
  | "proof"
  | "attribution"
  | "disclaimer"
  | "premium";

export type FooterSelectionHints = {
  bestFor: string[];
  avoidWhen: string[];
  visualWeight: "low" | "medium" | "high";
};

export type FooterCatalogEntry = {
  id: string;
  group: FooterTemplateGroup;
  name: string;
  description: string;
  tags: string[];
  requiredSlots: FooterSlotKey[];
  optionalSlots: FooterSlotKey[];
  closureIntent: FooterClosureIntent;
  selectionHints: FooterSelectionHints;
  status: FooterTemplateStatus;
};

export type FooterTemplateCatalog = {
  schemaVersion: number;
  section: "footer";
  templates: FooterCatalogEntry[];
};

export type FooterTemplateBundle = {
  manifest: FooterTemplateManifest;
  html: string;
  css: string;
};

export type SlotValidationResult = {
  valid: boolean;
  missing: FooterSlotKey[];
  errors: string[];
};

export type RenderFooterResult = {
  html: string;
  validation: SlotValidationResult;
};

export type MergedArtboardDocument = {
  html: string;
  css: string;
};

export type FilterFootersInput = {
  closureIntent?: FooterClosureIntent;
  groups?: FooterTemplateGroup[];
  tags?: string[];
  visualWeight?: FooterSelectionHints["visualWeight"];
  limit?: number;
};

export type FilterFootersResult = {
  candidates: FooterCatalogEntry[];
  totalMatched: number;
  filterReason: string;
};

export type BuildFooterPreviewInput = {
  templateId: string;
  slots: FooterSlotPayload;
  preset: CanvasPreset;
};

export type InfographicCompositionInput = {
  preset: CanvasPreset;
  header?: {
    templateId: string;
    slots?: Record<string, string>;
  };
  bodyHtml?: string;
  bodyCss?: string;
  footer?: {
    templateId: string;
    slots?: FooterSlotPayload;
  };
};
