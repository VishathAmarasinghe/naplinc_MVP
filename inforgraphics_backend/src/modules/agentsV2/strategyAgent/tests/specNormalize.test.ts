import assert from "node:assert/strict";
import { routeBrief } from "../../intentRouter/briefRouter";
import { createStrategyToolContext } from "../strategyToolContext";
import {
  mergeDraftSectionsIntoNormalized,
  normalizeSemanticSpecInput,
} from "../services/specNormalize";
import { buildSemanticSpecFromDraftSections } from "../services/buildSpecFromDraftSections";

export function testMergeDraftSectionsWinsOnSparseFinalize() {
  const route = routeBrief({ topic: "AI reduces design time by 10x" });
  const ctx = createStrategyToolContext({
    requestId: "test",
    userBrief: {
      topic: "AI reduces design time by 10x",
      canvasPreset: "linkedin_1_1",
    },
    intentRoute: route,
    emit: () => {},
  });

  ctx.draftSections["section_proof"] = {
    id: "section_proof",
    purpose: "Proof",
    narrativeRole: "proof",
    rowSpanHint: 8,
    blocks: [
      { type: "feature", content: "Speed", iconQuery: "speed" },
      { type: "feature", content: "Quality", iconQuery: "quality" },
    ],
  };

  const normalized = normalizeSemanticSpecInput(
    {
      version: 2,
      archetypeId: "feature_list",
      memorySentence: "AI reduces design time by 10x",
      priorityOrder: ["section_proof"],
      sections: [
        {
          id: "section_proof",
          purpose: "Proof",
          narrativeRole: "proof",
          rowSpanHint: 8,
          blocks: [],
        },
      ],
      designIntent: {
        paletteCategory: route.paletteCategory,
        fontCategory: route.fontCategory,
      },
      icons: {},
    },
    ctx
  );

  const sections = normalized.sections as { id: string; blocks: { type: string }[] }[];
  const proof = sections.find((s) => s.id === "section_proof");
  assert.ok(proof);
  assert.equal(proof!.blocks.length, 2);
  assert.equal(proof!.blocks[0]!.type, "feature");
  console.log("✓ merge draft sections wins on sparse finalize");
}

export async function testBuildSpecFromDraftSections() {
  const route = routeBrief({
    topic: "AI reduces design time by 10x",
    bullets: ["Speed", "Quality", "Scale"],
  });
  const ctx = createStrategyToolContext({
    requestId: "test",
    userBrief: {
      topic: "AI reduces design time by 10x",
      bullets: ["Speed", "Quality", "Scale"],
      canvasPreset: "linkedin_1_1",
    },
    intentRoute: route,
    emit: () => {},
  });

  ctx.draftSections["section_hero"] = {
    id: "section_hero",
    purpose: "Hook",
    narrativeRole: "hook",
    rowSpanHint: 10,
    blocks: [
      { type: "text", role: "title", content: "AI 10x faster" },
      { type: "text", role: "body", content: "For founders" },
    ],
  };
  ctx.draftSections["section_proof"] = {
    id: "section_proof",
    purpose: "Proof",
    narrativeRole: "proof",
    rowSpanHint: 8,
    blocks: [
      { type: "feature", content: "Speed", iconQuery: "speed" },
      { type: "feature", content: "Quality", iconQuery: "quality" },
    ],
  };

  const result = await buildSemanticSpecFromDraftSections(ctx, {
    archetypeId: "feature_list",
    memorySentence: "AI reduces design time by 10x",
  });

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.spec.sections.length, 2);
  const features = result.spec.sections.flatMap((s) =>
    s.blocks.filter((b) => b.type === "feature")
  );
  assert.ok(features.length >= 2);
  console.log("✓ build spec from draft sections");
}

export function testMergeDraftSectionsIntoNormalizedAddsMissing() {
  const route = routeBrief({ topic: "Test" });
  const ctx = createStrategyToolContext({
    requestId: "t",
    userBrief: { topic: "Test", canvasPreset: "linkedin_1_1" },
    intentRoute: route,
    emit: () => {},
  });
  ctx.draftSections["a"] = {
    id: "a",
    blocks: [{ type: "text", role: "title", content: "A" }],
  };
  ctx.draftSections["b"] = {
    id: "b",
    blocks: [{ type: "text", role: "body", content: "B" }],
  };

  const merged = mergeDraftSectionsIntoNormalized(
    {
      version: 2,
      archetypeId: "feature_list",
      memorySentence: "Test",
      priorityOrder: ["a"],
      sections: [
        {
          id: "a",
          purpose: "A",
          narrativeRole: "hook",
          rowSpanHint: 8,
          blocks: [{ type: "text", role: "title", content: "A" }],
        },
      ],
      designIntent: {},
      icons: {},
    },
    ctx
  );

  const ids = (merged.sections as { id: string }[]).map((s) => s.id);
  assert.ok(ids.includes("a"));
  assert.ok(ids.includes("b"));
  console.log("✓ merge adds draft-only sections");
}
