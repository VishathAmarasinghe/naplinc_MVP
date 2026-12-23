import type { ContentPlan } from "../contentStrategist/schemas/contentPlan.schema";
import type { PostDesignSpec } from "./schemas/postDesignSpec.schema";

export type BodyComposerStreamEvent =
  | {
      type: "run_started";
      runId: string;
      timestamp: string;
      title: string;
    }
  | {
      type: "reasoning_delta";
      runId: string;
      timestamp: string;
      text: string;
    }
  | {
      type: "assistant_delta";
      runId: string;
      timestamp: string;
      text: string;
    }
  | {
      type: "tool_call_started";
      runId: string;
      timestamp: string;
      toolName: string;
      toolCallId?: string;
      inputPreview?: string;
    }
  | {
      type: "tool_call_completed";
      runId: string;
      timestamp: string;
      toolName: string;
      toolCallId?: string;
      preview?: string;
    }
  | {
      type: "template.preview.completed";
      runId: string;
      timestamp: string;
      registry: string;
      templateId: string;
      cellId?: string;
    }
  | {
      type: "template.selected";
      runId: string;
      timestamp: string;
      band: "header" | "footer" | "body";
      registry: string;
      templateId: string;
      cellId?: string;
    }
  | {
      type: "body.assembly.completed";
      runId: string;
      timestamp: string;
      rowCount: number;
      cellCount: number;
    }
  | {
      type: "body.validation.completed";
      runId: string;
      timestamp: string;
      ok: boolean;
    }
  | {
      type: "post_design.ready";
      runId: string;
      timestamp: string;
      postDesign: PostDesignSpec;
      usedFallback: boolean;
    }
  | {
      type: "composition.document.ready";
      runId: string;
      timestamp: string;
      html: string;
      css: string;
      postDesign?: PostDesignSpec;
    }
  | {
      type: "run_finished";
      runId: string;
      timestamp: string;
      usedFallback: boolean;
      warning?: string;
    }
  | {
      type: "error";
      runId: string;
      timestamp: string;
      message: string;
    };

export type BodyComposerStreamPayload = {
  contentPlan: ContentPlan;
};
