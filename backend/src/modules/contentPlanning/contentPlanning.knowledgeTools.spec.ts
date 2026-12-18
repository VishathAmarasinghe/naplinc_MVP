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
    stage: "planner_orchestrator",
    toolName: "findCoverageGapsTool",
  });

  assertActionAllowed({
    policy,
    stage: "planner_orchestrator",
    toolName: "extractStructuredFactsTool",
  });
  assertActionAllowed({
    policy,
    stage: "planner_orchestrator",
    toolName: "getDocumentStatsTool",
  });
  assertActionAllowed({
    policy,
    stage: "planner_orchestrator",
    toolName: "readDocumentSectionsTool",
  });
  assertActionAllowed({
    policy,
    stage: "planner_orchestrator",
    toolName: "readDocumentTool",
  });

  assertThrows(
    () =>
      assertActionAllowed({
        policy,
        stage: "finalizer_guard",
        toolName: "queryPlanKnowledgeTool",
      }),
    "Finalizer guard stage should not call retrieval tools directly"
  );
}
