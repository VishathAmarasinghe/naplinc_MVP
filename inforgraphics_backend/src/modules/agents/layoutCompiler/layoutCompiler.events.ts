import type { LayoutDocument } from "./types";

export type LayoutCompilerStreamEvent =
  | {
      type: "run_started";
      runId: string;
      timestamp: string;
      title: string;
      mode?: "llm_stepwise" | "deterministic";
    }
  | {
      type: "layout_scaffold";
      runId: string;
      timestamp: string;
      layoutDocument: LayoutDocument;
      plannedUnits: number;
    }
  | {
      type: "unit_started";
      runId: string;
      timestamp: string;
      unitId: string;
      unitKind: "scaffold" | "section" | "nested" | "card";
      sectionId: string;
      parentSectionId?: string;
      label: string;
      rowStart?: number;
      rowSpan?: number;
    }
  | {
      type: "section_patch";
      runId: string;
      timestamp: string;
      sectionId: string;
      unitId: string;
      layoutDocument: LayoutDocument;
      validation: { ok: boolean; errors: string[]; warnings: string[] };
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
      type: "layout_complete";
      runId: string;
      timestamp: string;
      layoutDocument: LayoutDocument;
      chatSummary: string;
      usedFallback: boolean;
      mode?: "llm_stepwise" | "deterministic";
    }
  | {
      type: "run_finished";
      runId: string;
      timestamp: string;
      warning?: string;
      usedFallback: boolean;
      mode?: "llm_stepwise" | "deterministic";
    }
  | {
      type: "error";
      runId: string;
      timestamp: string;
      message: string;
    };
