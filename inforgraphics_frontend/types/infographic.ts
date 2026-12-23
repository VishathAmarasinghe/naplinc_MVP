import type { ComposedDocument, PostDesignSpec } from "@/types/postDesign";

export type CanvasPreset = "linkedin_1_1" | "linkedin_4_5";

export type TemplateHints = {
  registry: "card" | "html-diagram" | "svg-diagram";
  infoFormat?: string;
  diagramType?: string;
  itemCount?: number;
  notes?: string;
};

export type ContentPlanSection = {
  id: string;
  band: "header" | "body" | "footer";
  order: number;
  purpose: string;
  layoutIntent: string;
  content: Record<string, unknown>;
  templateHints?: TemplateHints;
  notesForDesigner?: string;
};

export type ContentPlan = {
  schemaVersion: 2;
  canvasPreset: CanvasPreset;
  title: string;
  thinkingTrace: {
    realMessage: string;
    coreInsight: string;
    memorySentence: string;
    primaryIntent: string;
    secondaryIntent?: string;
    assumptions?: string[];
    storyStructure?: {
      primaryPattern: string;
      hybridPatterns?: string[];
    };
    cognitiveLoadNotes?: string;
  };
  designGuidance: {
    memorySentenceRole: string;
    eyeFlow: string;
    density?: "airy" | "balanced" | "dense";
    designDecisions: {
      palette: string;
      fonts: string;
      iconCollection: string;
      layoutStory: string;
    };
  };
  designSystem: {
    colorPresetId: string;
    colorPresetName: string;
    fontComboId: string;
    fontComboLabel: string;
    emotionRationale: string;
  };
  sections: ContentPlanSection[];
  iconCollectionLock: {
    prefix: string;
    rationale: string;
  };
  enrichmentNotes?: string;
  chatSummary: string;
};

export type CompiledNode = {
  id: string;
  sectionId?: string;
  blockId?: string;
  kind: "text" | "icon" | "shape" | "image" | "arrow" | "container";
  bbox: { x: number; y: number; width: number; height: number };
  styles: Record<string, unknown>;
  renderPayload: { text?: string; role?: string };
};

export type CompiledLayout = {
  schemaVersion: 1;
  canvasPreset: CanvasPreset;
  widthPx: number;
  heightPx: number;
  nodes: CompiledNode[];
  warnings: string[];
};

export type InfographicProject = {
  id: string;
  title: string;
  canvasPreset: CanvasPreset;
  brief: string | null;
  contentPlan: ContentPlan | null;
  postDesign: PostDesignSpec | null;
  composedDocument: ComposedDocument | null;
  sectionOrder: string[];
  compiledLayout: CompiledLayout | null;
  createdAt: string;
  updatedAt: string;
};
