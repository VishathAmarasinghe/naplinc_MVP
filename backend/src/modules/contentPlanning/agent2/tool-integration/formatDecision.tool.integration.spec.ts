import "./loadEnv";
import {
  createDefaultAgent2Deps,
  executeFormatDecision,
  Agent2OpenAINotConfiguredError,
} from "../index";
import { integrationContext } from "./integrationContext";
import { assert, logSection } from "./testAssert";

/**
 * Runnable: npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/formatDecision.tool.integration.spec.ts
 */
export async function runFormatDecisionIntegrationSpecs(): Promise<void> {
  let deps;
  try {
    deps = createDefaultAgent2Deps();
  } catch (e) {
    if (e instanceof Agent2OpenAINotConfiguredError) {
      console.warn("Skipping: OPENAI_API_KEY not configured");
      return;
    }
    throw e;
  }

  const baseCtx = {
    workspace_id: integrationContext.workspaceId,
    plan_id: integrationContext.planId,
    strategy_context: { tone: "professional", narrative_arc: "story", content_pillars: ["growth"] },
    audience: "founders",
  };

  logSection("F1 rule-based — carousel keywords");
  const f1 = await executeFormatDecision(
    {
      ...baseCtx,
      post_seed: {
        working_title: "5-slide carousel on hiring loops",
        angle: null,
        pillar: null,
      },
      options: { prefer_llm: false, allowed_formats: ["TEXT", "CAROUSEL", "QUESTION"] },
    },
    deps
  );
  assert(["TEXT", "CAROUSEL", "QUESTION"].includes(f1.recommended_type), "valid type");

  logSection("F2 rule-based — question keywords");
  const f2 = await executeFormatDecision(
    {
      ...baseCtx,
      post_seed: {
        working_title: "Which hiring mistake costs founders the most — speed or quality?",
        angle: null,
        pillar: null,
      },
      options: { prefer_llm: false },
    },
    deps
  );
  assert(f2.recommended_type === "QUESTION", "question keywords");

  logSection("F3 restrict to TEXT only");
  const f3 = await executeFormatDecision(
    {
      ...baseCtx,
      post_seed: { working_title: "carousel swipe framework", angle: null, pillar: null },
      options: { prefer_llm: false, allowed_formats: ["TEXT"] },
    },
    deps
  );
  assert(f3.recommended_type === "TEXT", "forced TEXT");

  logSection("F4 LLM path (optional)");
  const f4 = await executeFormatDecision(
    {
      ...baseCtx,
      post_seed: { working_title: "Quarterly review", angle: "reflection", pillar: "ops" },
      options: { prefer_llm: true, allowed_formats: ["TEXT", "CAROUSEL", "QUESTION"] },
    },
    deps
  );
  assert(f4.rationale.length > 0, "rationale from LLM or fallback");
}

if (require.main === module) {
  runFormatDecisionIntegrationSpecs()
    .then(() => console.log("\nformatDecision integration: ok"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
