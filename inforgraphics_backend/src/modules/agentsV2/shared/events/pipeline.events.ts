import type { ContentPlan } from "../../../agents/contentStrategist/schemas/contentPlan.schema";
import type { DesignBlueprint } from "../contracts/designBlueprint.schema";
import type { BlueprintSection } from "../contracts/designBlueprint.schema";
import type { IntentRoute } from "../contracts/intentRoute.schema";
import type {
  PartialSection,
  SemanticLayoutSpec,
} from "../contracts/semanticLayoutSpec.schema";
import type { SpatialBlueprint } from "../../layoutPlanner/schemas/spatialBlueprint.schema";
import type { LayoutPatch } from "../../patchEngine/schemas/layoutPatch.schema";
import type { StrategyAgreementSection } from "../contracts/strategyAgreement.schema";

type BaseEvent = {
  requestId: string;
  timestamp: string;
};

export type AgentsV2StreamEvent =
  | (BaseEvent & { type: "run_started"; topic: string })
  | (BaseEvent & { type: "intent.routed"; route: IntentRoute })
  | (BaseEvent & {
      type: "section.draft";
      sectionId: string;
      section: PartialSection;
    })
  | (BaseEvent & {
      type: "blueprint.section.draft";
      sectionId: string;
      section: Partial<BlueprintSection> & { id: string };
    })
  | (BaseEvent & { type: "blueprint.complete"; blueprint: DesignBlueprint })
  | (BaseEvent & { type: "blueprint.updated"; blueprint: DesignBlueprint })
  | (BaseEvent & {
      type: "blueprint.locked";
      blueprint: DesignBlueprint;
      spec: SemanticLayoutSpec;
    })
  | (BaseEvent & {
      type: "strategy.session.started";
      sessionId: string;
      topic: string;
    })
  | (BaseEvent & {
      type: "strategy.ready_to_generate";
      sessionId: string;
      blueprint: DesignBlueprint;
      spec: SemanticLayoutSpec;
      brief: import("../contracts/userBrief.schema").UserBrief;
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
  | (BaseEvent & {
      type: "strategy.flow.started";
      sessionId: string;
      topic: string;
      turnCount: number;
    })
  | (BaseEvent & {
      type: "strategy.turn.started";
      sessionId: string;
      turnIndex: number;
      userMessage: string;
    })
  | (BaseEvent & {
      type: "strategy.interview.complete";
      sessionId: string;
      blueprint: DesignBlueprint;
      spec: SemanticLayoutSpec;
      brief: import("../contracts/userBrief.schema").UserBrief;
      locked: boolean;
      usedFallback?: boolean;
    })
  | (BaseEvent & {
      type: "strategy.flow.complete";
      sessionId: string;
      phase: "interview" | "compile";
      locked: boolean;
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
  | (BaseEvent & {
      type: "assistant_delta";
      text: string;
    })
  | (BaseEvent & {
      type: "reasoning_delta";
      text: string;
    })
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
  | (BaseEvent & { type: "body.validation.completed"; ok: boolean })
  | (BaseEvent & {
      type: "post_design.ready";
      postDesign: Record<string, unknown>;
      usedFallback?: boolean;
    })
  | (BaseEvent & {
      type: "composition.document.ready";
      html: string;
      css: string;
      postDesign?: Record<string, unknown>;
      contentPlan?: ContentPlan;
    })
  | (BaseEvent & {
      type: "layout.zone.draft";
      sectionId: string;
      zone: Record<string, unknown>;
    })
  | (BaseEvent & { type: "layout.plan.ready"; blueprint: SpatialBlueprint })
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

export function eventTimestamp(): string {
  return new Date().toISOString();
}
