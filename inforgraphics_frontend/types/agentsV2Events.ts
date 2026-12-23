import type { ContentPlan } from "@/types/infographic";
import type { CanvasPreset } from "@/types/layoutDocument";
import type { LayoutPatch } from "@/types/layoutPatch";
import type { PostDesignSpec } from "@/types/postDesign";

export type UserBrief = {
  topic: string;
  audience?: string;
  tone?: string;
  bullets?: string[];
  canvasPreset?: CanvasPreset | null;
};

export type IntentRoute = {
  storyArchetypeId?: string;
  storyArchetypeLabel?: string;
  layoutPatternId?: string;
  paletteCategory?: string;
  suggestedSectionCount?: number;
};

export type PartialSection = {
  id: string;
  purpose?: string;
  narrativeRole?: "hook" | "proof" | "insight" | "closure";
  rowSpanHint?: number;
  blocks?: Array<Record<string, unknown>>;
  notesForAgent2?: string;
};

export type SemanticLayoutSpec = {
  topic?: string;
  sections?: PartialSection[];
  designIntent?: {
    colorPresetId?: string;
    fontComboId?: string;
    iconPrefix?: string;
  };
  [key: string]: unknown;
};

type BaseEvent = {
  requestId: string;
  timestamp: string;
};

export type PipelinePhase =
  | "idle"
  | "strategy"
  | "layout_plan"
  | "compose"
  | "compile"
  | "validate"
  | "done"
  | "error";

export type CotStepId =
  | "route"
  | "draft"
  | "design"
  | "plan"
  | "compile"
  | "validate";

export type CotStepStatus = "complete" | "active" | "pending";

export type ToolCallState = {
  id: string;
  name: string;
  state: "input-streaming" | "input-available" | "output-available" | "output-error";
  input?: unknown;
  output?: unknown;
  error?: string;
};

export type CompileTaskStatus = "pending" | "running" | "done" | "failed" | "fixed";

export type CompileTask = {
  partId: string;
  sectionId: string;
  status: CompileTaskStatus;
  message?: string;
  usedFallback?: boolean;
};

export type DesignPicks = {
  colorPresetId?: string;
  colorPresetName?: string;
  fontComboId?: string;
  fontComboLabel?: string;
  iconPrefix?: string;
  iconQuery?: string;
  iconCount?: number;
};

export type StrategyAgreementSection = {
  id: string;
  title: string;
  bullets: string[];
  layout: "heading" | "full_width" | "two_column" | "three_column" | "footer";
  columns?: Array<{ label?: string; bullets?: string[] }>;
  heightPct?: number;
};

export type DesignBlueprint = Record<string, unknown>;

export type AgentsV2StreamEvent =
  | (BaseEvent & { type: "run_started"; topic: string })
  | (BaseEvent & {
      type: "strategy.session.started";
      sessionId: string;
      topic: string;
    })
  | (BaseEvent & {
      type: "strategy.turn.complete";
      sessionId: string;
      assistantText?: string;
    })
  | (BaseEvent & {
      type: "strategy.wireframe.ready";
      sections: StrategyAgreementSection[];
      html: string;
      css: string;
      title?: string;
      chatSummary?: string;
    })
  | (BaseEvent & { type: "blueprint.updated"; blueprint: DesignBlueprint })
  | (BaseEvent & {
      type: "blueprint.locked";
      blueprint: DesignBlueprint;
      spec: SemanticLayoutSpec;
    })
  | (BaseEvent & {
      type: "strategy.ready_to_generate";
      sessionId: string;
      blueprint: DesignBlueprint;
      spec: SemanticLayoutSpec;
      brief: UserBrief;
    })
  | (BaseEvent & {
      type: "blueprint.section.draft";
      sectionId: string;
      section: Record<string, unknown>;
    })
  | (BaseEvent & { type: "blueprint.complete"; blueprint: DesignBlueprint })
  | (BaseEvent & { type: "intent.routed"; route: IntentRoute })
  | (BaseEvent & {
      type: "section.draft";
      sectionId: string;
      section: PartialSection;
    })
  | (BaseEvent & {
      type: "design.creation.started";
      sessionId: string;
      title: string;
      sectionCount: number;
    })
  | (BaseEvent & {
      type: "design.creation.complete";
      sessionId: string;
      validationOk: boolean;
      warnings?: string[];
    })
  | (BaseEvent & {
      type: "design.palette_selected";
      colorPresetId: string;
      colorPresetName?: string;
    })
  | (BaseEvent & {
      type: "design.font_selected";
      fontComboId: string;
      fontComboLabel?: string;
    })
  | (BaseEvent & {
      type: "design.icons_suggested";
      prefix: string;
      query: string;
      count: number;
    })
  | (BaseEvent & {
      type: "design.alternate_picked";
      colorPresetId?: string | null;
      fontComboId?: string | null;
    })
  | (BaseEvent & {
      type: "tool_call_started";
      toolName: string;
      toolCallId?: string;
      inputPreview?: string;
    })
  | (BaseEvent & {
      type: "tool_call_completed";
      toolName: string;
      toolCallId?: string;
      preview?: string;
    })
  | (BaseEvent & { type: "assistant_delta"; text: string })
  | (BaseEvent & { type: "reasoning_delta"; text: string })
  | (BaseEvent & {
      type: "content.planned";
      sectionCount: number;
      bodySectionCount: number;
      bands: { header: number; body: number; footer: number };
    })
  | (BaseEvent & {
      type: "handoff_complete";
      contentPlan: ContentPlan;
      chatSummary: string;
      usedFallback: boolean;
    })
  | (BaseEvent & { type: "strategy.complete"; spec: SemanticLayoutSpec })
  | (BaseEvent & {
      type: "body.layout.planned";
      sectionCount: number;
      bodySectionCount: number;
    })
  | (BaseEvent & {
      type: "template.preview.completed";
      registry: string;
      templateId: string;
      cellId?: string;
    })
  | (BaseEvent & { type: "body.validation.completed"; ok: boolean })
  | (BaseEvent & {
      type: "post_design.ready";
      postDesign: PostDesignSpec;
      usedFallback?: boolean;
    })
  | (BaseEvent & {
      type: "template.selected";
      band: "header" | "footer" | "body";
      registry: string;
      templateId: string;
      cellId?: string;
    })
  | (BaseEvent & {
      type: "body.assembly.completed";
      rowCount: number;
      cellCount: number;
    })
  | (BaseEvent & {
      type: "composition.document.ready";
      html: string;
      css: string;
      postDesign?: PostDesignSpec;
      contentPlan?: ContentPlan;
    })
  | (BaseEvent & {
      type: "layout.zone.draft";
      sectionId: string;
      zone: Record<string, unknown>;
    })
  | (BaseEvent & { type: "layout.plan.ready"; blueprint: Record<string, unknown> })
  | (BaseEvent & { type: "layout.scaffold.ready"; layout: Record<string, unknown> })
  | (BaseEvent & {
      type: "section.compile.started";
      partId: string;
      sectionId: string;
    })
  | (BaseEvent & { type: "layout.patch"; patch: LayoutPatch })
  | (BaseEvent & {
      type: "section.compile.completed";
      partId: string;
      sectionId: string;
      usedFallback?: boolean;
    })
  | (BaseEvent & {
      type: "section.compile.failed";
      partId: string;
      sectionId: string;
      message: string;
    })
  | (BaseEvent & { type: "layout.document.ready"; layout: Record<string, unknown> })
  | (BaseEvent & { type: "layout.validation.started" })
  | (BaseEvent & { type: "layout.validation.passed" })
  | (BaseEvent & {
      type: "layout.validation.failed";
      errors: Array<Record<string, unknown>>;
      fixes?: Array<Record<string, unknown>>;
    })
  | (BaseEvent & {
      type: "layout.section.fixed";
      sectionId: string;
      partId?: string;
    })
  | (BaseEvent & {
      type: "layout.update";
      layout: Record<string, unknown>;
      patchCount?: number;
    })
  | (BaseEvent & {
      type: "run_finished";
      usedFallback: boolean;
      warning?: string;
    })
  | (BaseEvent & { type: "error"; message: string });

export function isAgentsV2StreamEvent(value: unknown): value is AgentsV2StreamEvent {
  return (
    typeof value === "object" &&
    value !== null &&
    "type" in value &&
    typeof (value as { type: unknown }).type === "string"
  );
}
