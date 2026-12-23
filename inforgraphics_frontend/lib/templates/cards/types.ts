import type { CanvasPreset } from "@/types/infographic";

export type CardTemplateGroup =
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "10"
  | "11"
  | "12"
  | "13"
  | "14"
  | "15"
  | "16"
  | "17"
  | "18"
  | "19"
  | "20"
  | "21"
  | "22"
  | "23"
  | "24"
  | "25"
  | "26"
  | "27"
  | "28"
  | "29"
  | "30"
  | "31"
  | "32"
  | "33"
  | "34"
  | "35"
  | "36"
  | "37";

export type CardTemplateStatus = "active" | "draft" | "deprecated";

export type CardInfoFormat =
  | "stat_list"
  | "ranking_table"
  | "lottery_list"
  | "formula_grid"
  | "feature_row"
  | "process_steps"
  | "feature_icon_spotlight"
  | "process_top_badge"
  | "stat_icon_gutter"
  | "timeline_workflow"
  | "app_integration_list"
  | "citation_rules"
  | "significance_list"
  | "perspective_split"
  | "before_after"
  | "ship_grid"
  | "brand_setup_list"
  | "ranked_columns"
  | "dept_module"
  | "profile_spotlight"
  | "inside_split"
  | "usecase_list"
  | "pricing_spotlight"
  | "capability_matrix"
  | "learning_directory"
  | "status_panel"
  | "citation_blueprint"
  | "biz_model_split"
  | "roadmap_timeline"
  | "model_selection"
  | "funnel_pyramid"
  | "io_matrix"
  | "seo_comparison"
  | "domain_metrics"
  | "dual_track"
  | "audit_sheet";

export type CardAccent = "sage" | "coral" | "teal" | "orange" | "forest";

/** One subcard inside a repeatable region (icon, title, body, etc.). */
export type CardSubcardItem = Record<string, string>;

export type CardRepeatableConfig = {
  min: number;
  max: number;
  itemSlots: {
    required: string[];
    optional: string[];
  };
};

export type CardRepeatableMap = Record<string, CardRepeatableConfig>;

export type CardSlotKey =
  | "headerTitle"
  | "col1Header"
  | "col2Header"
  | "formula"
  | "item1Number"
  | "item1Title"
  | "item1Body"
  | "item1Text"
  | "item1GutterIcon"
  | "item1Lead"
  | "item2Number"
  | "item2Title"
  | "item2Body"
  | "item2Text"
  | "item2GutterIcon"
  | "item2Lead"
  | "item3Number"
  | "item3Title"
  | "item3Body"
  | "item3Text"
  | "item3GutterIcon"
  | "item3Lead"
  | "item4GutterIcon"
  | "item4Number"
  | "item4Lead"
  | "item4Body"
  | "item5GutterIcon"
  | "item5Number"
  | "item5Lead"
  | "item5Body"
  | "cell1"
  | "cell2"
  | "cell3"
  | "cell4"
  | "feature1"
  | "feature2"
  | "feature3"
  | "feature1Icon"
  | "feature1Body"
  | "feature2Icon"
  | "feature2Body"
  | "feature3Icon"
  | "feature3Body"
  | "row1Label"
  | "row1Value"
  | "row2Label"
  | "row2Value"
  | "row3Label"
  | "row3Value"
  | "step1Number"
  | "step1Text"
  | "step1Title"
  | "step1Body"
  | "step2Number"
  | "step2Text"
  | "step2Title"
  | "step2Body"
  | "step3Number"
  | "step3Text"
  | "step3Title"
  | "step3Body"
  | "step4Number"
  | "step4Text"
  | "step4Title"
  | "step4Body"
  | "introText"
  | "labelText"
  | "beforeTitle"
  | "beforeBadge"
  | "beforeBody"
  | "afterTitle"
  | "afterBadge"
  | "afterBody"
  | "badgeText"
  | "title"
  | "description"
  | "useWhenLabel"
  | "useWhenText"
  | "reportsDividerLabel"
  | "headerIcon"
  | "bodyText"
  | "heroIcon"
  | "heroNumber"
  | "heroTitle"
  | "headerBadge"
  | "timeBadge"
  | "linkUrl"
  | "footerText"
  | "toolsSectionTitle"
  | "stepLabel"
  | "stageBadge"
  | "replaceLabel"
  | "replaceBody"
  | "inputsTitle"
  | "outputsTitle"
  | "globalBadge"
  | "headerSubtitle"
  | "scoreOutputLabel"
  | "scoreValue";

export type CardSlotPayload = Partial<Record<CardSlotKey, string>> &
  Record<string, string | CardSubcardItem[] | undefined>;

export type CardTemplateLayout = {
  accent: CardAccent;
  infoFormat: CardInfoFormat;
};

export type CardTemplateManifest = {
  id: string;
  version: number;
  group: CardTemplateGroup;
  name: string;
  description: string;
  status: CardTemplateStatus;
  sourceRef?: string;
  slots: {
    required: CardSlotKey[];
    optional: CardSlotKey[];
  };
  repeatable?: CardRepeatableMap;
  layout: CardTemplateLayout;
  supportsPresets: CanvasPreset[];
  tags: string[];
  files: {
    html: string;
    css: string;
  };
};

export type CardCatalogEntry = {
  id: string;
  group: CardTemplateGroup;
  name: string;
  description: string;
  tags: string[];
  requiredSlots: CardSlotKey[];
  optionalSlots: CardSlotKey[];
  repeatable?: CardRepeatableMap;
  accent: CardAccent;
  infoFormat: CardInfoFormat;
  sourceType: number;
  status: CardTemplateStatus;
};

export type CardTemplateCatalog = {
  schemaVersion: number;
  section: "card";
  source?: string;
  templates: CardCatalogEntry[];
};

export type CardTemplateBundle = {
  manifest: CardTemplateManifest;
  html: string;
  css: string;
};

export type SlotValidationResult = {
  valid: boolean;
  missing: CardSlotKey[];
  errors: string[];
};

export type RenderCardResult = {
  html: string;
  validation: SlotValidationResult;
};

export type BuildCardPreviewInput = {
  templateId: string;
  slots: CardSlotPayload;
  preset: CanvasPreset;
};

export type CardPreviewDocument = {
  html: string;
  css: string;
  templateId: string;
  validation: SlotValidationResult;
};
