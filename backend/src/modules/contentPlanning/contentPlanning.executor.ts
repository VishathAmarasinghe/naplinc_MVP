import {
  assertActionAllowed,
  type PlanningAgentName,
  type PlanningStage,
  type PlanningToolName,
  type ResolvedExecutionPolicy,
} from "./contentPlanning.policy";

export type GuardedExecutionAudit = {
  stage: PlanningStage;
  actionType: "TOOL_CALL" | "AGENT_CALL";
  targetName: string;
  args: Record<string, unknown>;
  status: "approved" | "blocked" | "completed" | "failed";
  errorMessage?: string;
  durationMs?: number;
};

export async function executeGuardedTool<T>(params: {
  policy: ResolvedExecutionPolicy;
  stage: PlanningStage;
  toolName: PlanningToolName;
  args?: Record<string, unknown>;
  timeoutMs?: number;
  run: () => Promise<T> | T;
  onAudit?: (audit: GuardedExecutionAudit) => Promise<void> | void;
}): Promise<T> {
  const args = (params.args ?? {}) as Record<string, unknown>;
  assertActionAllowed({
    policy: params.policy,
    stage: params.stage,
    toolName: params.toolName,
  });
  await params.onAudit?.({
    stage: params.stage,
    actionType: "TOOL_CALL",
    targetName: params.toolName,
    args,
    status: "approved",
  });

  const timeoutMs = Math.max(2000, params.timeoutMs ?? 30_000);
  const started = Date.now();
  let timer: NodeJS.Timeout | null = null;
  try {
    const out = await Promise.race([
      Promise.resolve(params.run()),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Tool timeout: ${params.toolName}`)), timeoutMs);
      }),
    ]);
    await params.onAudit?.({
      stage: params.stage,
      actionType: "TOOL_CALL",
      targetName: params.toolName,
      args,
      status: "completed",
      durationMs: Math.max(1, Date.now() - started),
    });
    return out;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown tool execution error";
    await params.onAudit?.({
      stage: params.stage,
      actionType: "TOOL_CALL",
      targetName: params.toolName,
      args,
      status: "failed",
      errorMessage: message.slice(0, 1000),
      durationMs: Math.max(1, Date.now() - started),
    });
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function assertGuardedAgentAllowed(params: {
  policy: ResolvedExecutionPolicy;
  stage: PlanningStage;
  agentName: PlanningAgentName;
}) {
  assertActionAllowed({
    policy: params.policy,
    stage: params.stage,
    agentName: params.agentName,
  });
}
