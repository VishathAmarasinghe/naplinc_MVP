import {
  PRIMARY_PLANNER_SYSTEM_PROMPT,
  PLANNER_TOOL_CATALOG,
  PROMPT_METADATA,
  PROMPT_REGISTRY_VERSION,
} from "./contentPlanning.prompts";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

export function runContentPlanningPromptSpecs() {
  assert(PROMPT_REGISTRY_VERSION === "v5.2.0", "Prompt registry version must be v5.2.0");
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes('"requestedPostCount": number'),
    "Primary planner prompt must enforce direct final artifact schema"
  );
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes("You may only choose from allowedActions"),
    "Primary planner prompt must enforce allowedActions constraint"
  );
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes("queryPlanKnowledgeTool"),
    "Primary planner prompt must include retrieval-first routing"
  );
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes("You are a highly experienced LinkedIn content planner"),
    "Primary planner prompt must use planner persona"
  );
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes("documentRefs"),
    "Primary planner prompt must document compact document refs in payload"
  );
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes("metadata-only"),
    "Primary planner prompt must enforce metadata-only payload contract"
  );
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes("chatHistory"),
    "Primary planner prompt must document optional session chatHistory"
  );
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes("goalContract"),
    "Primary planner prompt must include goal contract context"
  );
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes("What you are given each turn"),
    "Primary planner prompt must separate inputs from capabilities"
  );
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes("requested post count"),
    "Primary planner prompt must anchor planning to requested post count"
  );
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes("Do not full-read by default"),
    "Primary planner prompt must enforce progressive reading over default full reads"
  );
  assert(
    Array.isArray(PLANNER_TOOL_CATALOG.tools) && PLANNER_TOOL_CATALOG.tools.length >= 8,
    "Tool catalog JSON must include planner tools"
  );
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes("getDocumentStatsTool") &&
      PRIMARY_PLANNER_SYSTEM_PROMPT.includes("readDocumentTool"),
    "Primary planner prompt must include progressive document reading flow"
  );
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes("Mandatory stats-first policy"),
    "Primary planner prompt must enforce stats-first reading policy"
  );
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes("finalizePlanFallbackTool"),
    "Primary planner prompt must include deterministic fallback finalization"
  );
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes("truncated=true"),
    "Primary planner prompt must gate finalization on truncated document reads"
  );
  assert(
    PROMPT_METADATA.prompts.primaryPlanner.promptVersion === "v5.2.0",
    "Prompt metadata should track primary planner version"
  );
  assert(
    PRIMARY_PLANNER_SYSTEM_PROMPT.includes("CONTENT UNDERSTANDING"),
    "Primary planner prompt must include content understanding contract"
  );
}
