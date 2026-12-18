export const CONTENT_PLAN_STATUSES = [
  "draft",
  "in_progress",
  "completed",
  "archived",
] as const;

export type ContentPlanStatus = (typeof CONTENT_PLAN_STATUSES)[number];

export const CONTENT_PLAN_RUN_STATUSES = [
  "pending",
  "running",
  "completed",
  "failed",
  "cancelled",
] as const;

export type ContentPlanRunStatus = (typeof CONTENT_PLAN_RUN_STATUSES)[number];

export type CreateContentPlanInput = {
  topic: string;
  goal: string;
  postCount: number;
  audiences?: string[];
  audienceNotes?: string;
};

export type ListContentPlansInput = {
  limit?: number;
  cursor?: string;
  status?: ContentPlanStatus;
};

export const CONTENT_PLAN_STATUS_UPDATE_VALUES = [
  "draft",
  "in_review",
  "approved",
  "archived",
] as const;

export type ContentPlanStatusUpdateValue =
  (typeof CONTENT_PLAN_STATUS_UPDATE_VALUES)[number];

export type UpdateContentPlanStatusInput = {
  status: ContentPlanStatusUpdateValue;
};

export const CONTENT_PLAN_MANUAL_POST_TYPES = [
  "text",
  "carousel",
  "question",
] as const;

export type ContentPlanManualPostType =
  (typeof CONTENT_PLAN_MANUAL_POST_TYPES)[number];

export type ManualContentPlanPostInput = {
  title: string;
  type: ContentPlanManualPostType;
  angle?: string;
  goal?: string;
  hook?: string;
  cta?: string;
  why_this_format?: string;
  description?: string;
  [key: string]: unknown;
};

export type UpdateContentPlanManualInput = {
  topic: string;
  goal: string;
  strategy?: Record<string, unknown> | null;
  knowledgeBase?: {
    notes?: string[];
    links?: string[];
    assetIds?: string[];
  };
  posts: ManualContentPlanPostInput[];
};

export type CreateContentPlanRunInput = {
  intake: {
    topic?: string;
    goal?: string;
    postCount?: number;
    audiences?: string[];
    audienceNotes?: string;
    knowledgeBase?: {
      notes?: string[];
      links?: string[];
      assetIds?: string[];
    };
    chatHistory?: Array<{
      role: "user" | "assistant" | "system";
      content: string;
      timestamp?: string;
    }>;
    [key: string]: unknown;
  };
  idempotencyKey?: string;
  /**
   * Options for `POST .../runs/stream-agent2` — legacy `/runs/stream` ignores this.
   * When `includeKnowledgeIngestion` is true (default), notes/links/assets are chunked + embedded before the LangGraph.
   */
  agent2?: {
    includeKnowledgeIngestion?: boolean;
  };
};

export type ContentPlanningStreamEvent =
  | {
      type: "run_started";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
    }
  | {
      type: "agent_step";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      agent: string;
      label: string;
      status: "running" | "completed" | "failed";
    }
  | {
      type: "agent_reasoning_summary";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      agent: string;
      summary: string;
      confidence: "high" | "medium" | "low";
      assumptions?: string[];
    }
  | {
      type: "agent_metric";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      agent: string;
      metricKey: string;
      metricValue: number;
    }
  | {
      type: "agent_tool_call";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      agent: string;
      toolName: string;
      status: "running" | "completed" | "failed";
      inputSummary?: string;
      outputSummary?: string;
      durationMs?: number;
      errorMessage?: string;
    }
  | {
      type: "router_decision";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      decisionIntent: string;
      nextAction: "TOOL_CALL" | "FINALIZE";
      targetName: string;
      confidence: "high" | "medium" | "low";
    }
  | {
      type: "policy_check";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      status: "approved" | "blocked" | "running" | "completed";
      stage: string;
      actionType: "TOOL_CALL";
      targetName: string;
      reason?: string;
    }
  | {
      type: "tool_call_audit";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      stage: string;
      toolName: string;
      status: "approved" | "completed" | "failed";
      durationMs?: number;
      errorMessage?: string;
    }
  | {
      type: "governance_block";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      stage: string;
      actionType: "TOOL_CALL";
      targetName: string;
      reason: string;
    }
  | {
      type: "retrieval_result";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      agent: "retriever";
      documentsFound: number;
      chunksSelected: number;
      topSources: string[];
    }
  | {
      type: "heartbeat";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      status: "running";
    }
  | {
      type: "done";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      final: Record<string, unknown>;
    }
  | {
      type: "error";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      message: string;
    }
  | {
      type: "graph_stream";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      mode: "updates" | "messages" | "tools" | "debug" | "values" | "custom" | "unknown";
      payloadPreview: string;
    }
  | {
      type: "orchestrator_graph_values";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      /** Which node last wrote state (best-effort from stream chunk keys) */
      nodeHint?: string;
      payloadPreview: string;
    }
  | {
      type: "orchestrator_route";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      pendingRoute: string;
      rationale?: string;
    }
  /** Architecture doc: workflow boundary for SSE consumers */
  | {
      type: "workflow_start";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      workflow: "agent2_orchestrator";
    }
  /** Emitted when a graph node finishes (from LangGraph `updates` stream). */
  | {
      type: "node_end";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      node: string;
    }
  /** Inner-tool telemetry from LangGraph `tools` stream mode (strategy/content agents). */
  | {
      type: "orchestrator_tool_stream";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      event: "on_tool_start" | "on_tool_end" | "on_tool_error" | "on_tool_event";
      toolName: string;
      toolCallId?: string;
      preview?: string;
    };
