import type { CanvasPreset } from "@/types/infographic";

export type DiagramSemanticType =
  | "process_sequence"
  | "process_timeline"
  | "process_timeline_vertical"
  | "funnel_stages"
  | "hub_cycle"
  | "chronology"
  | "swot_matrix"
  | "input_output_flow";

export type SvgDiagramCatalogEntry = {
  id: string;
  registryId: string;
  displayName: string;
  type: string;
  diagramType: string;
  category: string;
  templateBase: string;
  templateVersion: string;
  count: number;
  minCount: number;
  maxCount: number;
  orientation: string;
  hasIcons: boolean;
  hasText: boolean;
  requireCentralSubject: boolean;
  width: number;
  height: number;
  rank: number;
  placeholderKeys: string[];
  bindingProfile: string;
  hasAssets: boolean;
  assetPaths: {
    svg: string;
    meta: string;
  };
  selectionHints: {
    bestFor: string[];
    avoidWhen: string[];
    visualWeight: "low" | "medium" | "high";
    formality: "casual" | "professional" | "corporate";
  };
  contentSignals: {
    semanticTypes: DiagramSemanticType[];
    minItemCount: number;
    maxItemCount: number;
    keywords: string[];
  };
};

export type SvgDiagramCatalog = {
  schemaVersion: number;
  section: "svg-diagram";
  generatedAt: string;
  pilotOnly: boolean;
  templates: SvgDiagramCatalogEntry[];
};

export type PlaceholderBounds = {
  key: string;
  elementId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: "text" | "icon" | "unknown";
};

export type SvgDiagramCompanionMeta = {
  id: string;
  diagram_type?: string;
  steps?: number;
  has_icons?: boolean;
  has_text?: boolean;
  placeholders?: Record<string, string>;
  layout_structure?: {
    orientation?: string;
    has_title?: boolean;
    has_buttons?: boolean;
  };
  dimensions?: { width?: number; height?: number };
  shapes?: {
    rect?: Array<{
      id: string;
      width?: string;
      height?: string;
      transform?: string;
    }>;
  };
};

export type SvgDiagramSlotPayload = {
  title?: string;
  subtitle?: string;
  placeholders: Record<string, string>;
  icons?: Record<string, string>;
};

export type FilterSvgDiagramsInput = {
  semanticType?: DiagramSemanticType;
  types?: string[];
  itemCount?: number;
  itemCountMin?: number;
  itemCountMax?: number;
  orientation?: string;
  needsIcons?: boolean;
  needsCentralSubject?: boolean;
  hasAssets?: boolean;
  preset?: CanvasPreset;
  limit?: number;
};

export type FilterSvgDiagramsResult = {
  candidates: SvgDiagramCatalogEntry[];
  filterReason: string;
  totalMatched: number;
};

export type SvgDiagramTemplateBundle = {
  entry: SvgDiagramCatalogEntry;
  svg: string;
  meta: SvgDiagramCompanionMeta;
  bounds: PlaceholderBounds[];
};

export type RenderSvgDiagramResult = {
  html: string;
  css: string;
  width: number;
  height: number;
};
