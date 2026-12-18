/** SSE payloads for plan edit chat (architecture doc). */

export type PlanEditChatStreamEvent =
  | {
      type: "chat_run_started";
      chatRunId: string;
      sessionId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      turnKind?: "discuss" | "edit";
    }
  | {
      type: "reasoning_delta";
      chatRunId: string;
      sessionId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      text: string;
      phase?: "planning" | "post_tool" | "synthesis";
    }
  | {
      type: "reasoning_summary";
      chatRunId: string;
      sessionId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      text: string;
      phase?: "planning" | "post_tool" | "synthesis";
    }
  | {
      type: "agent_step";
      chatRunId: string;
      sessionId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      label: string;
      status?: string;
    }
  | {
      type: "assistant_delta";
      chatRunId: string;
      sessionId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      text: string;
    }
  | {
      type: "tool_call_started";
      chatRunId: string;
      sessionId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      toolName: string;
      toolCallId?: string;
    }
  | {
      type: "tool_call_completed";
      chatRunId: string;
      sessionId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      toolName: string;
      toolCallId?: string;
      preview?: string;
    }
  | {
      type: "tool_call_error";
      chatRunId: string;
      sessionId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      toolName: string;
      toolCallId?: string;
      errorCode?: string;
      message: string;
    }
  | {
      type: "patch_proposed";
      chatRunId: string;
      sessionId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      summary: string;
      ops: unknown[];
      changedPaths: string[];
    }
  | {
      type: "patch_applied";
      chatRunId: string;
      sessionId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
    }
  | {
      type: "plan_updated";
      chatRunId: string;
      sessionId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      changedPaths: string[];
    }
  | {
      type: "done";
      chatRunId: string;
      sessionId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
    }
  | {
      type: "error";
      chatRunId?: string;
      sessionId?: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      message: string;
    }
  | {
      type: "heartbeat";
      chatRunId: string;
      sessionId: string;
      workspaceId: string;
      planId: string;
      timestamp: string;
      status: string;
    };
