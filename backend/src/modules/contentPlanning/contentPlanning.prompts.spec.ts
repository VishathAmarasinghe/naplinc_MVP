import {
  CLARIFIER_SYSTEM_PROMPT,
  CRITIC_SYSTEM_PROMPT,
  INSIGHT_SYSTEM_PROMPT,
  PLANNER_SYSTEM_PROMPT,
  PROMPT_METADATA,
  PROMPT_REGISTRY_VERSION,
  REFLECTION_SYSTEM_PROMPT,
  STRATEGY_SYSTEM_PROMPT,
  SUPERVISOR_SYSTEM_PROMPT,
} from "./contentPlanning.prompts";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

export function runContentPlanningPromptSpecs() {
  assert(PROMPT_REGISTRY_VERSION === "v2.0.0", "Prompt registry version must be v2.0.0");
  assert(
    SUPERVISOR_SYSTEM_PROMPT.includes('"nextAction": "TOOL_CALL" | "AGENT_CALL" | "FINALIZE"'),
    "Supervisor prompt must enforce nextAction schema"
  );
  assert(
    SUPERVISOR_SYSTEM_PROMPT.includes('"decisionChecklist"'),
    "Supervisor prompt must include decisionChecklist gate"
  );
  assert(
    SUPERVISOR_SYSTEM_PROMPT.includes("You may only choose from allowedActions"),
    "Supervisor prompt must enforce allowedActions constraint"
  );
  assert(
    CLARIFIER_SYSTEM_PROMPT.includes('"ambiguityTypes"'),
    "Clarifier prompt must include ambiguity taxonomy"
  );
  assert(
    INSIGHT_SYSTEM_PROMPT.includes('"evidenceRefs"'),
    "Insight prompt must require evidence references"
  );
  assert(
    STRATEGY_SYSTEM_PROMPT.includes("needsRetrieval"),
    "Strategy prompt must support retrieval fallback"
  );
  assert(
    PLANNER_SYSTEM_PROMPT.includes("Never fabricate citation IDs"),
    "Planner prompt must prohibit fabricated citation IDs"
  );
  assert(
    CRITIC_SYSTEM_PROMPT.includes('"rejectionReasons"'),
    "Critic prompt must include rejection reasons"
  );
  assert(
    REFLECTION_SYSTEM_PROMPT.includes('"whyNotFinalize"'),
    "Reflection prompt must justify non-finalization"
  );
  assert(
    PROMPT_METADATA.prompts.supervisor.promptVersion === "v2.0.0",
    "Prompt metadata should track supervisor version"
  );
}
