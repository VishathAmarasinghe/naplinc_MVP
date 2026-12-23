import type { ContentPlan, StrategistHandoff } from "./types";

export type ContentStrategistStreamEvent =
  | {
      type: "run_started";
      runId: string;
      timestamp: string;
      topic: string;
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
      type: "tool_call_error";
      runId: string;
      timestamp: string;
      toolName: string;
      toolCallId?: string;
      message: string;
    }
  | {
      type: "content.planned";
      runId: string;
      timestamp: string;
      sectionCount: number;
      bodySectionCount: number;
      bands: { header: number; body: number; footer: number };
    }
  | {
      type: "handoff_complete";
      runId: string;
      timestamp: string;
      contentPlan: ContentPlan;
      handoff: StrategistHandoff;
      chatSummary: string;
      usedFallback: boolean;
    }
  | {
      type: "run_finished";
      runId: string;
      timestamp: string;
      warning?: string;
      usedFallback: boolean;
    }
  | {
      type: "error";
      runId: string;
      timestamp: string;
      message: string;
    };
