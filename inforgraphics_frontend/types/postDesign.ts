import type { CanvasPreset, ContentPlan } from "@/types/infographic";

export type TemplateBookend = {
  source: "template";
  templateId: string;
  slots: Record<string, unknown>;
};

export type BodyCellRef = {
  cellId: string;
  registry: "card" | "html-diagram" | "svg-diagram";
  templateId: string;
  slots?: Record<string, unknown>;
};

export type BodyComposition = {
  rows: Array<{
    rowId: string;
    layoutClass: string;
    cells: BodyCellRef[];
  }>;
};

export type PostDesignSpec = {
  schemaVersion: 2;
  preset: CanvasPreset;
  canvas: { widthPx: number; heightPx: number };
  header: TemplateBookend;
  body: { html: string; css: string };
  bodyComposition?: BodyComposition;
  footer: TemplateBookend;
  layoutRationale: string;
  chatSummary: string;
};

export type ComposedDocument = {
  html: string;
  css: string;
};

export type ApplyPostDesignInput = {
  document: ComposedDocument;
  postDesign: PostDesignSpec;
  contentPlan?: ContentPlan;
};
