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
    [key: string]: unknown;
  };
  idempotencyKey?: string;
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
      nextAction: "TOOL_CALL" | "AGENT_CALL" | "FINALIZE";
      targetName: string;
      confidence: "high" | "medium" | "low";
    }
  | {
      type: "policy_check";
      runId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      status: "approved" | "blocked";
      stage: string;
      actionType: "TOOL_CALL" | "AGENT_CALL";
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
      actionType: "TOOL_CALL" | "AGENT_CALL";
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
    };
