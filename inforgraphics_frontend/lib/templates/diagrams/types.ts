import type { CanvasPreset } from "@/types/infographic";

export type DiagramTemplateGroup = "1" | "2" | "3" | "4" | "5" | "6";

export type DiagramTemplateStatus = "active" | "draft" | "deprecated";

export type DiagramCategory = "structural" | "chart";

export type DiagramType =
  | "timeline_horizontal"
  | "funnel_layers"
  | "io_matrix"
  | "bar_horizontal"
  | "progress_row"
  | "donut";

export type DiagramRenderMode = "css" | "svg_static" | "svg_computed";

export type DiagramAccent = "sage" | "coral" | "teal" | "orange" | "forest";

export type DiagramSubcardItem = Record<string, string>;

export type DiagramRepeatableConfig = {
  min: number;
  max: number;
  itemSlots: {
    required: string[];
    optional: string[];
  };
};

export type DiagramRepeatableMap = Record<string, DiagramRepeatableConfig>;

export type DiagramSlotKey =
  | "title"
  | "subtitle"
  | "inputsTitle"
  | "outputsTitle"
  | "centerLabel"
  | "centerValue";

export type DiagramSlotPayload = Partial<Record<DiagramSlotKey, string>> &
  Record<string, string | DiagramSubcardItem[] | undefined>;

export type DiagramTemplateLayout = {
  accent: DiagramAccent;
  diagramType: DiagramType;
  diagramCategory: DiagramCategory;
  renderMode: DiagramRenderMode;
};

export type DiagramTemplateManifest = {
  id: string;
  version: number;
  group: DiagramTemplateGroup;
  name: string;
  description: string;
  status: DiagramTemplateStatus;
  sourceRef?: string;
  slots: {
    required: DiagramSlotKey[];
    optional: DiagramSlotKey[];
  };
  repeatable?: DiagramRepeatableMap;
  computedFields?: string[];
  layout: DiagramTemplateLayout;
  supportsPresets: CanvasPreset[];
  tags: string[];
  files: {
    html: string;
    css: string;
  };
};

export type DiagramCatalogEntry = {
  id: string;
  group: DiagramTemplateGroup;
  name: string;
  description: string;
  tags: string[];
  requiredSlots: DiagramSlotKey[];
  optionalSlots: DiagramSlotKey[];
  repeatable?: DiagramRepeatableMap;
  accent: DiagramAccent;
  diagramType: DiagramType;
  diagramCategory: DiagramCategory;
  renderMode: DiagramRenderMode;
  status: DiagramTemplateStatus;
};

export type DiagramTemplateCatalog = {
  schemaVersion: number;
  section: "diagram";
  source?: string;
  templates: DiagramCatalogEntry[];
};

export type DiagramTemplateBundle = {
  manifest: DiagramTemplateManifest;
  html: string;
  css: string;
};

export type DiagramSlotValidationResult = {
  valid: boolean;
  missing: DiagramSlotKey[];
  errors: string[];
};

export type RenderDiagramResult = {
  html: string;
  validation: DiagramSlotValidationResult;
};

export type BuildDiagramPreviewInput = {
  templateId: string;
  slots: DiagramSlotPayload;
  preset: CanvasPreset;
};

export type DiagramPreviewDocument = {
  html: string;
  css: string;
  templateId: string;
  validation: DiagramSlotValidationResult;
};
