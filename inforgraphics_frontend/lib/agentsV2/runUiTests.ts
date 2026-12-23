import assert from "node:assert/strict";
import { parseSseBuffer } from "../api/agentsV2Stream";
import { applyPatch } from "../layout/applyPatch";
import { reducePipelineEvent } from "./reducePipelineEvent";
import type { LayoutDocument } from "@/types/layoutDocument";

function testParseSseBuffer() {
  const chunk =
    'data: {"type":"run_started","topic":"Test","requestId":"r1","timestamp":"t"}\n\n' +
    'data: {"type":"intent.routed","route":{},"requestId":"r1","timestamp":"t"}\n\n';
  const { events, remainder } = parseSseBuffer(chunk);
  assert.equal(events.length, 2);
  assert.equal(events[0]?.type, "run_started");
  assert.equal(remainder, "");
}

function testReducePipelineEventOrder() {
  const scaffold = reducePipelineEvent({
    type: "layout.scaffold.ready",
    layout: { meta: {}, canvas: {}, root: { id: "root", type: "stack" } },
    requestId: "r1",
    timestamp: "t",
  });
  assert.equal(scaffold.chatPatch.phase, "compile");
  assert.equal(scaffold.layoutActions[0]?.type, "set_scaffold");

  const patch = reducePipelineEvent({
    type: "layout.patch",
    patch: {
      op: "batch",
      version: 1,
      patches: [],
    },
    requestId: "r1",
    timestamp: "t",
  });
  assert.equal(patch.layoutActions[0]?.type, "apply_patch");
}

function testApplyPatchInsertSection() {
  const doc: LayoutDocument = {
    schemaVersion: 1,
    meta: { title: "T", canvasPreset: "linkedin_1_1" },
    canvas: {
      widthPx: 100,
      heightPx: 100,
      safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
      grid: { columns: 12, rows: 24, gutter: 8 },
    },
    root: {
      id: "root",
      type: "stack",
      children: [],
    },
  };

  const next = applyPatch(doc, {
    op: "insert_section",
    version: 1,
    target: "root",
    section: {
      id: "hero",
      type: "section",
      sectionKey: "hero",
      children: [],
    },
  });

  assert.equal(next.root.children?.length, 1);
  assert.equal(next.root.children?.[0]?.id, "hero");
}

function run() {
  testParseSseBuffer();
  testReducePipelineEventOrder();
  testApplyPatchInsertSection();
  console.log("agents-v2 UI tests passed (3)");
}

run();
