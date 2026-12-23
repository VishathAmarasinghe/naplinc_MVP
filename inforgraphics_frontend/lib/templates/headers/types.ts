import type { CanvasPreset } from "@/types/infographic";

export type HeaderTemplateGroup =
  | "A"
  | "B"
  | "C"
  | "D"
  | "E"
  | "F"
  | "G"
  | "H";

export type HeaderTemplateStatus = "active" | "draft" | "deprecated";

export type HeaderSlotKey =
  | "title"
  | "subtitle"
  | "category"
  | "author"
  | "icon"
  | "logo"
  | "highlight"
  | "lead"
  | "trail"
  | "number"
  | "badge"
  | "metric"
  | "metricFrom"
  | "metricTo"
  | "label"
  | "keyword1"
  | "keyword2"
  | "keyword3"
  | "left"
  | "right"
  | "vs"
  | "year"
  | "timelineFrom"
  | "timelineTo"
  | "reportLabel"
  | "arrow"
  | "caseLabel";

export type HeaderSlotPayload = Partial<Record<HeaderSlotKey, string>>;

export type HeaderTemplateLayout = {
  structure: "stack" | "split" | "grid" | "inline";
  iconPosition: "none" | "start" | "end" | "top" | "floating" | "side-badge" | "inline";
  emphasis?: string;
  alignment: "start" | "center" | "end";
};

export type HeaderTemplateManifest = {
  id: string;
  version: number;
  group: HeaderTemplateGroup;
  name: string;
  description: string;
  status: HeaderTemplateStatus;
  slots: {
    required: HeaderSlotKey[];
    optional: HeaderSlotKey[];
  };
  layout: HeaderTemplateLayout;
  supportsPresets: CanvasPreset[];
  estimatedHeightPx: Partial<Record<CanvasPreset, number>>;
  tags: string[];
  files: {
    html: string;
    css: string;
  };
};

export type HeaderCatalogEntry = {
  id: string;
  group: HeaderTemplateGroup;
  name: string;
  description: string;
  tags: string[];
  requiredSlots: HeaderSlotKey[];
  optionalSlots: HeaderSlotKey[];
  iconPosition: HeaderTemplateLayout["iconPosition"];
  status: HeaderTemplateStatus;
};

export type HeaderTemplateCatalog = {
  schemaVersion: number;
  section: "header";
  templates: HeaderCatalogEntry[];
};

export type HeaderTemplateBundle = {
  manifest: HeaderTemplateManifest;
  html: string;
  css: string;
};

export type SlotValidationResult = {
  valid: boolean;
  missing: HeaderSlotKey[];
  errors: string[];
};

export type RenderHeaderResult = {
  html: string;
  validation: SlotValidationResult;
};

export type MergedArtboardDocument = {
  html: string;
  css: string;
};

export type BuildHeaderPreviewInput = {
  templateId: string;
  slots: HeaderSlotPayload;
  preset: CanvasPreset;
};
