import assert from "node:assert/strict";
import type { LayoutNode } from "../../../agents/layoutCompiler/types/layoutDocument.types";
import { validateLayoutDocument } from "../validateLayoutDocument";
import { suggestFixes } from "../fix/suggestFixes";
import { autoRecoverSection } from "../fix/autoRecoverSection";

function statCard(id: string, colStart: number): LayoutNode {
  return {
    id,
    type: "card",
    grid: { colStart, colSpan: 4, rowStart: 1, rowSpan: 4 },
    card: { variant: "elevated", semantic: "statistic", layout: "vertical" },
    children: [
      {
        id: `${id}-icon`,
        type: "component",
        grid: { colStart: 1, colSpan: 4, rowStart: 1, rowSpan: 2 },
        component: { kind: "icon", icon: { prefix: "material-symbols", name: "speed" } },
      },
      {
        id: `${id}-value`,
        type: "component",
        grid: { colStart: 1, colSpan: 4, rowStart: 3, rowSpan: 1 },
        component: { kind: "text", role: "stat", content: "3×" },
      },
      {
        id: `${id}-label`,
        type: "component",
        grid: { colStart: 1, colSpan: 4, rowStart: 4, rowSpan: 1 },
        component: { kind: "text", role: "label", content: "Speed" },
      },
    ],
  };
}

export function testGridOverflowStructured() {
  const section: LayoutNode = {
    id: "proof",
    type: "section",
    grid: { colStart: 1, colSpan: 12, rowStart: 1, rowSpan: 8 },
    subgrid: { columns: 12, rows: 8 },
    children: [
      {
        id: "wide",
        type: "component",
        grid: { colStart: 1, colSpan: 14, rowStart: 1, rowSpan: 2 },
        component: { kind: "text", role: "title", content: "Too wide" },
      },
    ],
  };

  const result = validateLayoutDocument({
    document: section,
    mode: "section",
    context: { sectionId: "proof", subgrid: { columns: 12, rows: 8 } },
  });

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.code === "GRID_OVERFLOW"));
  console.log("✓ validator grid overflow structured");
}

export function testOverlapStructured() {
  const section: LayoutNode = {
    id: "proof",
    type: "section",
    grid: { colStart: 1, colSpan: 12, rowStart: 1, rowSpan: 8 },
    subgrid: { columns: 12, rows: 8 },
    children: [
      {
        id: "a",
        type: "component",
        grid: { colStart: 1, colSpan: 6, rowStart: 1, rowSpan: 2 },
        component: { kind: "text", role: "title", content: "A" },
      },
      {
        id: "b",
        type: "component",
        grid: { colStart: 4, colSpan: 6, rowStart: 1, rowSpan: 2 },
        component: { kind: "text", role: "body", content: "B" },
      },
    ],
  };

  const result = validateLayoutDocument({
    document: section,
    mode: "section",
    context: { subgrid: { columns: 12, rows: 8 } },
  });

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.code === "OVERLAP"));
  const fixes = suggestFixes(result.errors);
  assert.ok(fixes.some((f) => f.type === "SHIFT_DOWN"));
  console.log("✓ validator overlap + fix suggestion");
}

export function testStatCardContract() {
  const badCard: LayoutNode = {
    id: "stat-bad",
    type: "card",
    grid: { colStart: 1, colSpan: 4, rowStart: 1, rowSpan: 4 },
    card: { semantic: "statistic" },
    children: [
      {
        id: "stat-bad-value",
        type: "component",
        grid: { colStart: 1, colSpan: 4, rowStart: 1, rowSpan: 1 },
        component: { kind: "text", role: "stat", content: "1" },
      },
    ],
  };

  const section: LayoutNode = {
    id: "metrics",
    type: "section",
    grid: { colStart: 1, colSpan: 12, rowStart: 1, rowSpan: 4 },
    subgrid: { columns: 12, rows: 4 },
    children: [badCard],
  };

  const result = validateLayoutDocument({
    document: section,
    mode: "section",
    context: { layoutPatternId: "stats_row_cards", subgrid: { columns: 12, rows: 4 } },
  });

  assert.ok(result.errors.some((e) => e.code === "CARD_STRUCTURE_INVALID"));
  console.log("✓ validator stat card contract");
}

export function testInvalidNodeTree() {
  const section: LayoutNode = {
    id: "bad",
    type: "section",
    grid: { colStart: 1, colSpan: 12, rowStart: 1, rowSpan: 4 },
    subgrid: { columns: 12, rows: 4 },
    children: [
      {
        id: "leaf-with-kids",
        type: "component",
        grid: { colStart: 1, colSpan: 12, rowStart: 1, rowSpan: 2 },
        component: { kind: "text", role: "body", content: "x" },
        children: [
          {
            id: "illegal",
            type: "component",
            grid: { colStart: 1, colSpan: 4, rowStart: 1, rowSpan: 1 },
            component: { kind: "text", role: "body", content: "y" },
          },
        ],
      },
    ],
  };

  const result = validateLayoutDocument({
    document: section,
    mode: "section",
    context: { subgrid: { columns: 12, rows: 4 } },
  });

  assert.ok(result.errors.some((e) => e.code === "INVALID_NODE_TREE"));
  console.log("✓ validator invalid node tree");
}

export function testAutoRecoverClamp() {
  const section: LayoutNode = {
    id: "opening",
    type: "section",
    grid: { colStart: 1, colSpan: 12, rowStart: 1, rowSpan: 8 },
    subgrid: { columns: 12, rows: 8 },
    children: [
      {
        id: "title",
        type: "component",
        grid: { colStart: 1, colSpan: 12, rowStart: 1, rowSpan: 12 },
        component: { kind: "text", role: "title", content: "Title" },
      },
    ],
  };

  const recovered = autoRecoverSection(section, {
    subgrid: { columns: 12, rows: 8 },
    sectionId: "opening",
  });

  const after = validateLayoutDocument({
    document: recovered.node,
    mode: "section",
    context: { sectionId: "opening", subgrid: { columns: 12, rows: 8 } },
  });

  assert.equal(after.valid, true);
  assert.ok(recovered.appliedFixes.length > 0);
  console.log("✓ validator auto-recover clamp");
}

export function testValidStatSection() {
  const section: LayoutNode = {
    id: "metrics-proof",
    type: "section",
    grid: { colStart: 1, colSpan: 12, rowStart: 1, rowSpan: 4 },
    subgrid: { columns: 12, rows: 4 },
    children: [statCard("s1", 1), statCard("s2", 5)],
  };

  const result = validateLayoutDocument({
    document: section,
    mode: "section",
    context: { layoutPatternId: "stats_row_cards", subgrid: { columns: 12, rows: 4 } },
  });

  assert.equal(result.valid, true);
  console.log("✓ validator valid stat section");
}
