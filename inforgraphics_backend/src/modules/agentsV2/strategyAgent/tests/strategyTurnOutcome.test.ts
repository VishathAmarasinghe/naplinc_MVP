import assert from "node:assert/strict";
import {
  claimsStructureOnCanvas,
  contextReadyForWireframe,
  countUserTurns,
} from "../services/strategyTurnOutcome";
import {
  hasNewGatheredFacts,
  mergeGatheredContext,
} from "../services/gatheredContextMerge";
import { HumanMessage, AIMessage } from "@langchain/core/messages";

function testCountUserTurns() {
  const n = countUserTurns([
    new HumanMessage("hi"),
    new AIMessage("hello"),
    new HumanMessage("again"),
  ]);
  assert.equal(n, 2);
  console.log("✓ countUserTurns");
}

function testGatheredContextMerge() {
  const prev = { goal: "educate", audience: "engineers" };
  const merged = mergeGatheredContext(prev, {
    depth: "tactical",
    assumptions: ["LinkedIn 4:5"],
  });
  assert.equal(merged.depth, "tactical");
  assert.equal(merged.audience, "engineers");
  assert.equal(hasNewGatheredFacts(prev, { goal: "educate" }), false);
  assert.equal(hasNewGatheredFacts(prev, { depth: "deep" }), true);
  console.log("✓ gatheredContextMerge");
}

function testContextReady() {
  assert.equal(contextReadyForWireframe({ goal: "educate", audience: "devs" }, { topic: "AI" }), true);
  assert.equal(contextReadyForWireframe({}, { topic: "AI" }), false);
  console.log("✓ contextReadyForWireframe");
}

function testClaimsCanvas() {
  assert.equal(
    claimsStructureOnCanvas("I've placed the structure on your canvas"),
    true
  );
  assert.equal(claimsStructureOnCanvas("Who is your audience?"), false);
  console.log("✓ claimsStructureOnCanvas");
}

export function runStrategyTurnOutcomeTests() {
  testCountUserTurns();
  testGatheredContextMerge();
  testContextReady();
  testClaimsCanvas();
}
