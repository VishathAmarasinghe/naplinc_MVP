import type {
  AgentsV2StreamEvent,
  CompileTask,
  CotStepId,
  CotStepStatus,
  DesignPicks,
  IntentRoute,
  PartialSection,
  PipelinePhase,
  ToolCallState,
} from "@/types/agentsV2Events";
import { deriveCotStepStatuses } from "@/lib/agentsV2/reducePipelineEvent";

export type AgentUiState = {
  phase: PipelinePhase;
  cotStepStatuses: Record<CotStepId, CotStepStatus>;
  reasoningLog: string;
  isReasoningStreaming: boolean;
  summaryText: string;
  toolCalls: ToolCallState[];
  sectionDrafts: PartialSection[];
  route: IntentRoute | null;
  designPicks: DesignPicks;
  compileTasks: CompileTask[];
  validationStatus: "pending" | "running" | "passed" | "failed";
  validationErrorCount: number;
  cotHeaderLabel: string;
};

export function buildAgentUiState(input: {
  phase: PipelinePhase;
  reasoningLog: string;
  summaryText: string;
  route: IntentRoute | null;
  sectionDrafts: Record<string, PartialSection>;
  designPicks: DesignPicks;
  toolCalls: Record<string, ToolCallState>;
  compileTasks: Record<string, CompileTask>;
  validationSummary: {
    status: "pending" | "running" | "passed" | "failed";
    errorCount?: number;
  };
  cotStepStatuses: Record<CotStepId, CotStepStatus>;
}): AgentUiState {
  const phase = input.phase;
  const cotStepStatuses =
    phase === "idle"
      ? deriveCotStepStatuses("idle")
      : input.cotStepStatuses;

  let cotHeaderLabel = "Planning your infographic…";
  if (phase === "compile" || phase === "validate") {
    cotHeaderLabel = "Building layout…";
  } else if (phase === "done") {
    cotHeaderLabel = "Complete";
  } else if (phase === "error") {
    cotHeaderLabel = "Run failed";
  } else if (phase === "layout_plan") {
    cotHeaderLabel = "Planning spatial layout…";
  } else if (phase === "compose") {
    cotHeaderLabel = "Composing templates…";
  }

  return {
    phase,
    cotStepStatuses,
    reasoningLog: input.reasoningLog,
    isReasoningStreaming:
      phase === "strategy" || phase === "compose" || phase === "layout_plan",
    summaryText: input.summaryText,
    toolCalls: Object.values(input.toolCalls),
    sectionDrafts: Object.values(input.sectionDrafts),
    route: input.route,
    designPicks: input.designPicks,
    compileTasks: Object.values(input.compileTasks),
    validationStatus: input.validationSummary.status,
    validationErrorCount: input.validationSummary.errorCount ?? 0,
    cotHeaderLabel,
  };
}

export function appendReasoning(current: string, append?: string): string {
  if (!append) return current;
  return current + append;
}

export function parseToolPreview(preview?: string): unknown {
  if (!preview) return undefined;
  try {
    return JSON.parse(preview) as unknown;
  } catch {
    return preview;
  }
}

export function applyToolCallStarted(
  toolCalls: Record<string, ToolCallState>,
  event: Extract<AgentsV2StreamEvent, { type: "tool_call_started" }>
): Record<string, ToolCallState> {
  const id = event.toolCallId || `${event.toolName}-${Date.now()}`;
  return {
    ...toolCalls,
    [id]: {
      id,
      name: event.toolName,
      state: "input-available",
      input: parseToolPreview(event.inputPreview),
    },
  };
}

export function applyToolCallCompleted(
  toolCalls: Record<string, ToolCallState>,
  event: Extract<AgentsV2StreamEvent, { type: "tool_call_completed" }>
): Record<string, ToolCallState> {
  const id =
    event.toolCallId ??
    Object.keys(toolCalls).find((k) => toolCalls[k]?.name === event.toolName);
  if (!id) return toolCalls;

  return {
    ...toolCalls,
    [id]: {
      ...toolCalls[id],
      id,
      name: event.toolName,
      state: "output-available",
      output: parseToolPreview(event.preview),
    },
  };
}
