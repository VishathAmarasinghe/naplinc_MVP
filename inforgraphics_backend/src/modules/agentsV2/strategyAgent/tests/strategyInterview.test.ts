import assert from "node:assert/strict";
import {
  clearStrategySessions,
  createStrategySession,
  getStrategySession,
} from "../session/strategySession.store";
import { startStrategySession, finalizeStrategySession } from "../session/strategyInterview.service";
import { designBlueprintToContentPlan } from "../services/designBlueprintToContentPlan";
import { buildFallbackDesignBlueprint } from "../fallback/buildFallbackDesignBlueprint";
import { routeBrief } from "../../intentRouter/briefRouter";

async function testSessionStore() {
  clearStrategySessions();
  const session = createStrategySession({
    userBrief: { topic: "AI skills vs prompting" },
    intentRoute: routeBrief({ topic: "AI skills vs prompting" }),
  });
  assert.ok(session.sessionId);
  assert.equal(getStrategySession(session.sessionId)?.status, "active");
  console.log("✓ strategy session store");
}

async function testStartAndFinalize() {
  clearStrategySessions();
  const { session } = startStrategySession({
    topic: "Remote work trends 2026",
    audience: "LinkedIn professionals",
  });
  assert.ok(session.sessionId);
  const route = session.intentRoute ?? routeBrief(session.userBrief);
  const blueprint = buildFallbackDesignBlueprint(session.userBrief, route);
  const finalized = finalizeStrategySession(session.sessionId);
  assert.equal(finalized.blueprint?.approval.status, "locked");
  assert.ok(finalized.spec);
  const plan = designBlueprintToContentPlan(blueprint, session.userBrief);
  assert.ok(plan.sections.length > 0);
  console.log("✓ start and finalize strategy session");
}

export async function runStrategyInterviewTests() {
  await testSessionStore();
  await testStartAndFinalize();
}
