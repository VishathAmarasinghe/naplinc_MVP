SECTION COMPILER — Full Architecture (Naplinc AI Layout Engine)

The Section Compiler is the engine that transforms:

Spatial Blueprint
+
Semantic Blocks

into:

Valid Section Layout JSON

This is the layer that actually builds the LayoutDocument structure.

But critically:

It builds ONLY ONE SECTION AT A TIME.

That is the core architectural decision that makes the system stable.

1. What the Section Compiler Actually Is

The Section Compiler is:

A constrained structural generation agent that converts semantic content into valid grid-based section JSON.

It is NOT:

a full document generator
a freeform designer
a pixel layout engine
a storytelling system

It ONLY:

fills a predefined spatial zone
using known layout rules
using known component schemas
inside a local subgrid
2. Core Responsibility

The Section Compiler takes:

Hero section
14-row subgrid
3 KPI blocks

and converts it into:

{
  "id": "hero",
  "type": "section",
  "children": [...]
}

with:

text nodes
cards
icons
nested sections
valid local coordinates
3. Why This Agent Exists Separately

Without this separation:

LLM tries to:
- understand narrative
- allocate space
- design hierarchy
- create cards
- generate nested JSON
- validate structure

Too much cognitive load.

With separation:

Layer	Responsibility
Agent 1	meaning
Planner	space
Section Compiler	structure
Validator	correctness

This dramatically improves stability.

4. MOST IMPORTANT RULE
The Section Compiler NEVER sees the entire document.

It only sees:

{
  "sectionId": "hero",
  "subgrid": {
    "columns": 12,
    "rows": 14
  },
  "blocks": [...]
}

This is the key to reducing:

token explosion
nesting confusion
overlap errors
invalid JSON
5. Section Compiler Input

The compiler receives:

{
  "section": {
    "id": "hero",
    "layoutPatternId": "hero_title_subtitle_stats",
    "rowSpan": 14
  },

  "zoneBlueprint": {
    "nestedZones": [
      {
        "id": "title-band",
        "rowStart": 2,
        "rowSpan": 4
      },
      {
        "id": "stats-band",
        "rowStart": 10,
        "rowSpan": 4
      }
    ]
  },

  "blocks": [
    {
      "type": "text",
      "role": "title",
      "content": "AI Layout Systems"
    },
    {
      "type": "kpi",
      "value": "3×",
      "label": "Speed"
    }
  ],

  "designIntent": {
    "iconTheme": "material-symbols"
  }
}
6. What the Compiler Produces

It outputs ONE valid section node:

{
  "id": "hero",
  "type": "section",
  "children": [...]
}

NOT the full LayoutDocument.

7. Compiler Internal Pipeline
STAGE 1 — Pattern Resolution

Compiler identifies:

layoutPatternId

Example:

hero_title_subtitle_stats

This determines:

section structure
card arrangement
expected spacing
typical placements
STAGE 2 — Component Mapping

Semantic blocks become structural nodes.

Example:

Semantic	Structural
title	text component
KPI	card
iconKey	icon component
STAGE 3 — Local Grid Placement

Compiler places components INSIDE LOCAL SUBGRID.

Example:

Hero section:
12 cols × 14 rows

NOT global canvas.

STAGE 4 — Nested Structure Compilation

Example:

hero
 └── stats-band
      └── cards

Compiler recursively builds child nodes.

STAGE 5 — Schema Normalization

Before validation:

inject defaults
normalize typography
enforce IDs
sanitize grids
STAGE 6 — Validation

Deterministic validator checks:

overlap
bounds
required fields
hierarchy validity
8. MOST IMPORTANT DESIGN DECISION
Compiler operates recursively.

NOT globally.

Bad:

Generate full 20k tree at once

Good:

compile(hero)
compile(footer)
compile(feature-row)

This is the correct architecture.

9. Nested Compilation Strategy

Example:

hero
 └── stats-section
      └── stat-card
           └── icon
           └── value
           └── label

Compiler recursion:

compile(section)
  → compile nested section
      → compile card
          → compile components

This avoids giant unstable JSON generation.

10. Compiler MUST Use Knowledge Tools

This is CRITICAL.

The compiler SHOULD NOT memorize schemas in prompt.

Instead:

use knowledge tools.
11. Component Knowledge Tools
A. get_component_spec

Example:

{
  "component": "card",
  "allowedChildren": ["icon", "text"],
  "requiredLayout": "vertical",
  "requiredRows": {
    "icon": "1-2",
    "value": "3",
    "label": "4"
  }
}
B. get_text_role_spec

Example:

{
  "role": "title",
  "allowedTypography": [
    "title",
    "hero"
  ],
  "alignment": [
    "center",
    "left"
  ]
}
C. get_layout_pattern

Example:

{
  "id": "hero_title_subtitle_stats",
  "recommendedStructure": [
    "title",
    "subtitle",
    "stats-band"
  ]
}
D. get_grid_rules

Example:

{
  "columns": 12,
  "rows": 24,
  "indexing": "1-based",
  "overlapAllowed": false
}
12. Why Knowledge Tools Matter

Without tools:

LLM hallucinates structure.

With tools:

LLM retrieves deterministic constraints.

This massively reduces:

invalid JSON
schema drift
retries
token usage
13. Compiler Tool Architecture
REQUIRED TOOLS
Tool	Purpose
get_section_task	current section payload
get_layout_pattern	pattern schema
get_component_spec	component rules
get_text_role_spec	typography constraints
get_grid_rules	layout constraints
validate_section_layout	deterministic validation
submit_section_layout	final submission
14. Compiler Does NOT Need These

❌ color selection
❌ font selection
❌ storytelling
❌ palette reasoning
❌ user intent analysis

Those belong to Agent 1.

15. Deterministic Validator (VERY IMPORTANT)

The validator must NOT be LLM-based.

Use:

Zod
JSON Schema
rule engine

Checks:

Check	Purpose
overlap	spatial correctness
bounds	grid safety
hierarchy	valid tree
stat card structure	enforced consistency
icon prefix	theme consistency
required fields	schema integrity
16. Compiler Retry System

Retries should happen:

per section only

NOT whole document.

Example:

Hero failed
↓
Retry hero only

This is massively cheaper.

17. Deterministic Auto-Fixes

Validator can auto-fix:

Issue	Fix
missing typography	inject default
invalid icon	remap
missing rowSpan	infer
duplicate IDs	rename
18. Section Compiler Output Example
{
  "id": "hero-stats",
  "type": "section",
  "sectionKey": "stats",
  "grid": {
    "colStart": 1,
    "colSpan": 12,
    "rowStart": 10,
    "rowSpan": 4
  },
  "subgrid": {
    "columns": 12,
    "rows": 4
  },
  "children": [
    {
      "id": "stat-1",
      "type": "card",
      "grid": {
        "colStart": 1,
        "colSpan": 4,
        "rowStart": 1,
        "rowSpan": 4
      }
    }
  ]
}
19. Compiler Should Generate JSON Incrementally

NEVER:

single giant JSON response

Instead:

stream patches

Example:

{
  "op": "addNode",
  "parentId": "hero",
  "node": {...}
}

This is dramatically more stable.

20. Recommended LangGraph Architecture
Planner
  ↓
Section Queue

hero
footer
features
comparison

↓ parallel workers ↓

Compiler Worker
  ↓
Validator
  ↓
Patch/Fix
  ↓
Commit

22. Why This Architecture Scales

This architecture handles:

✔ 20k+ layout trees
✔ deep nesting
✔ stable validation
✔ low retries
✔ streaming UI
✔ deterministic structure
✔ cheap execution

23. Final Mental Model

You are NOT asking AI to:

"Generate infographic JSON"

You are building:

A Visual Compilation Pipeline

Where:

Layer	Meaning
Agent 1	semantic compiler
Planner	spatial compiler
Section Compiler	structural compiler
Validator	correctness engine
Frontend	rendering engine

That is the correct architecture for Naplinc.
