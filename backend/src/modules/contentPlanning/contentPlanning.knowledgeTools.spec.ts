import { assertActionAllowed, resolveExecutionPolicy } from "./contentPlanning.policy";

function assertThrows(fn: () => void, message: string) {
  try {
    fn();
  } catch {
    return;
  }
  throw new Error(message);
}

export function runContentPlanningKnowledgeToolPolicySpecs() {
  const policy = resolveExecutionPolicy({
    workspaceId: "ws-test",
    planId: "plan-test",
  });

  assertActionAllowed({
    policy,
    stage: "strategy",
    toolName: "findCoverageGapsTool",
  });

  assertActionAllowed({
    policy,
    stage: "insight",
    toolName: "extractStructuredFactsTool",
  });

  assertThrows(
    () =>
      assertActionAllowed({
        policy,
        stage: "supervisor",
        toolName: "queryPlanKnowledgeTool",
      }),
    "Supervisor stage should not call tools directly"
  );
}
