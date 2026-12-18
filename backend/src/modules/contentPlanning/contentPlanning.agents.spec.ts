import { __agentInternalsForTests, type PlanItemDraft, type RetrievalEvidence } from "./contentPlanning.agents";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

export function runContentPlanningAgentsSpecs() {
  const evidence: RetrievalEvidence[] = [
    {
      chunkId: "c1",
      documentId: "d1",
      score: 0.9,
      sourceLabel: "doc-a",
      sourceType: "FILE",
      textPreview: "one",
    },
    {
      chunkId: "c2",
      documentId: "d1",
      score: 0.8,
      sourceLabel: "doc-a",
      sourceType: "FILE",
      textPreview: "two",
    },
    {
      chunkId: "c3",
      documentId: "d2",
      score: 0.7,
      sourceLabel: "doc-b",
      sourceType: "FILE",
      textPreview: "three",
    },
  ];
  const deduped = __agentInternalsForTests.buildCanonicalDocumentRefs(evidence);
  assert(deduped.length === 2, "buildCanonicalDocumentRefs should dedupe by canonical source identity");

  const draftedItems: PlanItemDraft[] = [
    {
      sequence: 1,
      title: "t1",
      type: "TEXT",
      description: "d",
      rationale: "r",
      citationChunkIds: ["c1"],
    },
  ];
  const scopedStats = __agentInternalsForTests.scopedToolArgs({
    toolName: "getDocumentStatsTool",
    rawArgs: { documentId: "d1" },
    runId: "r1",
    planId: "p1",
    workspaceId: "w1",
    evidence,
    draftedItems,
    intakeNotes: ["n1"],
    intake: { topic: "t", goal: "g", audiences: ["a"] },
    targetCount: 5,
  });
  assert(!("evidence" in scopedStats), "getDocumentStatsTool should not receive evidence blob");
  assert(!("items" in scopedStats), "getDocumentStatsTool should not receive drafted items");

  const scopedCitation = __agentInternalsForTests.scopedToolArgs({
    toolName: "enforceCitationCoverageTool",
    rawArgs: {},
    runId: "r1",
    planId: "p1",
    workspaceId: "w1",
    evidence,
    draftedItems,
    intakeNotes: ["n1"],
    intake: { topic: "t", goal: "g", audiences: ["a"] },
    targetCount: 5,
  });

  const scopedGaps = __agentInternalsForTests.scopedToolArgs({
    toolName: "findCoverageGapsTool",
    rawArgs: {},
    runId: "r1",
    planId: "p1",
    workspaceId: "w1",
    evidence,
    draftedItems,
    intakeNotes: [],
    intake: { topic: "AI SaaS", goal: "Leads", audiences: ["Founders"] },
    targetCount: 7,
  });
  assert(String((scopedGaps as any).goal).length > 0, "findCoverageGapsTool should receive goal from intake");
  assert(String((scopedGaps as any).audience).length > 0, "findCoverageGapsTool should receive audience from intake");
  assert(Array.isArray((scopedGaps as any).requiredThemes) && (scopedGaps as any).requiredThemes.length > 0, "findCoverageGapsTool should receive requiredThemes");

  const themes = __agentInternalsForTests.defaultRequiredThemesFromIntake({
    topic: "workflow automation",
    goal: "authority",
  });
  assert(themes.length >= 3, "defaultRequiredThemesFromIntake should produce themes");
  assert(Array.isArray((scopedCitation as any).items), "citation tool should receive items");
  assert(Array.isArray((scopedCitation as any).evidence), "citation tool should receive evidence");

  const scopedQualityEmptyDraft = __agentInternalsForTests.scopedToolArgs({
    toolName: "scorePlanQualityTool",
    rawArgs: {},
    runId: "r1",
    planId: "p1",
    workspaceId: "w1",
    evidence,
    draftedItems: [],
    intakeNotes: [],
    intake: { topic: "Topic A", goal: "g" },
    targetCount: 5,
  });
  assert(
    Array.isArray((scopedQualityEmptyDraft as any).items) &&
      (scopedQualityEmptyDraft as any).items.length > 0,
    "quality tools should receive evidence-backed stub items when draft is still empty"
  );

  const threadId = __agentInternalsForTests.buildPlannerThreadId("ws1", "p1", "r1");
  assert(threadId === "ws1:p1:r1", "thread id builder should be deterministic");

  const prompt = __agentInternalsForTests.plannerSystemPrompt();
  assert(
    prompt.includes('"requestedPostCount": number'),
    "planner runtime prompt should require direct final artifact JSON"
  );
  assert(
    !prompt.includes("Do NOT output nextAction/targetName JSON"),
    "planner runtime prompt should not use old nextAction router contract"
  );

  __agentInternalsForTests.assertNoRawCorpusInPlannerPayload({
    intakeSummary: { topic: "a" },
    documentRefs: [{ documentId: "d1" }],
  });
}
