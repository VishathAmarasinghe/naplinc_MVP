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
    stage: "finalizer",
    toolName: "scorePlanQualityTool",
  });

  assertThrows(
    () =>
      assertActionAllowed({
        policy,
        stage: "planner",
        toolName: "enforceUniquenessTool",
      }),
    "Planner stage should reject finalizer-only tool"
  );
}
