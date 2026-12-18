export type CanvasPreset = "linkedin_1_1" | "linkedin_4_5";

export type ContentBlock = {
  id: string;
  kind: string;
  text: string;
};

export type ContentSection = {
  id: string;
  type: string;
  blocks: ContentBlock[];
};

export type ContentPlan = {
  schemaVersion: 1;
  title: string;
  sections: ContentSection[];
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
  sectionOrder: string[];
  compiledLayout: CompiledLayout | null;
  createdAt: string;
  updatedAt: string;
};
