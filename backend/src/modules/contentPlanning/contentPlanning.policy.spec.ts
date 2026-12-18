import { assertActionAllowed, resolveExecutionPolicy } from "./contentPlanning.policy";

function assertThrows(fn: () => void, message: string) {
  try {
    fn();
  } catch {
    return;
  }
  throw new Error(message);
}

export function runContentPlanningPolicySpecs() {
  const policy = resolveExecutionPolicy({
    workspaceId: "ws-test",
    planId: "plan-test",
  });

  assertActionAllowed({
    policy,
    stage: "finalizer_guard",
    toolName: "scorePlanQualityTool",
  });

  assertThrows(
    () =>
      assertActionAllowed({
        policy,
        stage: "finalizer_guard",
        toolName: "queryPlanKnowledgeTool",
      }),
    "Finalizer guard stage should reject retrieval tools"
  );

  assertActionAllowed({
    policy,
    stage: "planner_orchestrator",
    toolName: "finalizePlanFallbackTool",
  });
}
