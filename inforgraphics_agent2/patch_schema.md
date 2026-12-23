1. CORE IDEA: LAYOUT AS PATCHED STATE (NOT GENERATED OBJECT)

Instead of:

{ "root": { "children": [...] } }

You operate on:

LAYOUT = base + patch1 + patch2 + patch3 ...

Each agent ONLY emits intentional diffs, never full structure.

⚙️ 2. PATCH SYSTEM OVERVIEW
Patch = atomic layout instruction

A patch is:

small
deterministic
mergeable
idempotent
validation-safe
📦 3. BASE PATCH SCHEMA (CORE)
type LayoutPatch =
  | InsertSectionPatch
  | UpdateNodePatch
  | DeleteNodePatch
  | MoveNodePatch
  | InsertComponentPatch
  | BatchPatch;
🧩 4. PATCH TYPES (PRODUCTION DESIGN)
🔵 4.1 INSERT SECTION PATCH (MOST IMPORTANT)

Used when adding hero / footer / stats / feature blocks.

{
  "op": "insert_section",
  "version": 1,
  "target": "root",
  "section": {
    "id": "hero",
    "type": "section",
    "sectionKey": "hero",

    "grid": {
      "colStart": 1,
      "colSpan": 12,
      "rowStart": 1,
      "rowSpan": 14
    },

    "subgrid": {
      "columns": 12,
      "rows": 14
    },

    "children": []
  },

  "meta": {
    "source": "spatialCompiler",
    "priority": 1
  }
}
🟢 4.2 INSERT COMPONENT PATCH

Used for text, icon, shapes, arrows.

{
  "op": "insert_component",
  "version": 1,
  "target": "hero",

  "component": {
    "id": "hero-title",
    "type": "component",

    "grid": {
      "colStart": 1,
      "colSpan": 12,
      "rowStart": 2,
      "rowSpan": 4
    },

    "component": {
      "kind": "text",
      "role": "title",
      "content": "AI layout engines",
      "typography": {
        "variant": "title",
        "fontWeight": 800,
        "textAlign": "center"
      }
    }
  }
}
🟠 4.3 UPDATE NODE PATCH (SAFE EDITS)

Used for spacing corrections, alignment fixes.

{
  "op": "update_node",
  "version": 1,
  "target": "hero-title",

  "changes": {
    "grid": {
      "rowStart": 3,
      "rowSpan": 5
    }
  }
}
🔴 4.4 MOVE NODE PATCH (REBALANCING)

Used when layout optimizer adjusts hierarchy.

{
  "op": "move_node",
  "version": 1,

  "nodeId": "stat-1",

  "from": {
    "parent": "hero-stats"
  },

  "to": {
    "parent": "hero-stats",
    "grid": {
      "colStart": 1
    }
  }
}
⚫ 4.5 DELETE NODE PATCH

Rare but needed for correction loops.

{
  "op": "delete_node",
  "version": 1,
  "target": "stat-arrow-1-2"
}
🟣 4.6 BATCH PATCH (IMPORTANT FOR PERFORMANCE)

This is your latency killer feature.

Instead of 10 calls → 1 call:

{
  "op": "batch",
  "version": 1,

  "patches": [
    { "op": "insert_component", "...": "..." },
    { "op": "insert_component", "...": "..." },
    { "op": "update_node", "...": "..." }
  ],

  "meta": {
    "section": "hero"
  }
}
🧠 5. PATCH MERGE RULES (CRITICAL)

This is where most systems fail.

RULE 1: ID MUST BE GLOBAL UNIQUE
hero-title (OK)
stat-1 (OK)
title (BAD ❌)
RULE 2: GRID VALIDATION IS ALWAYS POST-MERGE

Never trust LLM layout validity.

Always run:

validateGridBounds()
validateOverlap()
validateSubgridScope()
RULE 3: NESTED GRID CONTEXT SWITCH

Important rule:

Root grid → absolute coordinates (1..24)
Subgrid → relative coordinates (1..N)

Patch MUST declare:

"context": "root | hero | footer"
RULE 4: PATCH ORDER MATTERS

Apply in order:

1. insert_section
2. insert_component
3. update_node
4. move_node
5. delete_node
RULE 5: IDEMPOTENCY RULE

Same patch applied twice must NOT break layout.

So:

If node exists → ignore insert
If node missing → create
⚡ 6. LANGGRAPH INTEGRATION (HOW PATCHES FLOW)
SpatialCompilerWorker
      ↓
Generates PATCH
      ↓
PatchValidator Node
      ↓
PatchMerger Node
      ↓
StreamingPublisher
      ↓
Frontend UI update
🌊 7. STREAMING PATCH MODEL (IMPORTANT UX WIN)

Instead of waiting full layout:

You stream:

Step 1
{ "op": "insert_section", "id": "hero" }
Step 2
{ "op": "insert_component", "id": "hero-title" }
Step 3
{ "op": "insert_component", "id": "hero-stats" }

👉 frontend builds LIVE UI

💣 8. WHY THIS FIXES YOUR CURRENT SYSTEM
Before:
full JSON generation
nested errors
retry loops
20k token dumps
After PATCH SYSTEM:
Problem	Fix
invalid JSON	eliminated (no full JSON generation)
nesting errors	isolated per patch
latency	streaming patches
cost	small incremental calls
debugging	per-patch traceable
🧠 9. OPTIONAL UPGRADE (VERY POWERFUL)

Add this:

🔁 PATCH COMPENSATION SYSTEM

If validation fails:

reverse patch applied automatically
then regenerate only that section
🏁 FINAL SUMMARY

Your system becomes:

NOT a generator

but a:

🧱 “Layout State Machine with Patch-Based Construction”
