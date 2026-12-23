Naplinc AI Layout Engine — System Architecture (v1)
0. Overview

You are building a multi-agent infographic generation system that converts:

User → Structured semantic intent → Deterministic layout JSON → Frontend renderer

The system is NOT a free-form LLM generator.

It is a:

🧠 Semantic → Spatial → Structural compilation pipeline

1. Core Design Principles
1.1 Separation of Responsibilities
Layer	Responsibility
Agent 1	Content + storytelling + design intent
Layout Planner (NEW)	Spatial zoning (no components)
Agent 2	Section-level grid construction
Validator Engine	Deterministic correctness enforcement
Frontend	Rendering only (no logic)
1.2 Key Constraint Philosophy
❌ LLM is NOT allowed to:
generate full 20k JSON in one shot
decide pixel positions
resolve all nesting globally
invent layout rules
✅ LLM IS allowed to:
make structured decisions
work per section
request tools for schema knowledge
fill constrained templates
1.3 Grid System

All layouts use:

Canvas: 12 columns × 24 rows

Rules:

1-based indexing
no overlap allowed
nesting uses local subgrid system
spacing = structural (empty rows matter)
2. System Architecture (High Level)
USER INPUT
   ↓
[AGENT 1 — CONTENT STRATEGIST]
   ↓
Semantic Layout Spec (no coordinates)
   ↓
[LAYOUT PLANNER — NEW LAYER]
   ↓
Spatial Blueprint (zones only)
   ↓
[AGENT 2 — SECTION COMPILER (per section)]
   ↓
Section Layout JSON (partial)
   ↓
[VALIDATOR ENGINE — deterministic]
   ↓
Fix / Retry (section-level only)
   ↓
FINAL LayoutDocument
   ↓
FRONTEND RENDERER (12×24 grid UI)
3. Agent 1 — Content Strategist
3.1 Role

Transforms user input into:

A structured semantic infographic blueprint

NOT layout.

3.2 Output Type
Layout Intent Spec
3.3 Responsibilities
Produces:
story structure (hero → proof → closure)
section breakdown
KPI / feature / list data
design intent (palette, font, icon style)
rowSpan hints (ONLY approximate)
3.4 MUST NOT:
assign grid positions
define x/y coordinates
build LayoutDocument
3.5 Tools Used
Tool	Purpose
route_brief	choose archetype + structure
list_color_presets	palette options
select_color_preset	confirm palette
list_font_combos	font options
select_font_combo	confirm fonts
suggest_icons	pick icons
finalize_strategist_handoff	final output
3.6 Archetypes
Type	Meaning
announcement_stats	KPI-driven story
feature_list	feature breakdown
syllabus_breakdown	structured learning
comparison_split	comparison layout
3.7 Output Example (simplified)
{
  "archetype": "announcement_stats",
  "sections": [
    {
      "id": "hero",
      "rowSpanHint": 14,
      "blocks": [
        { "type": "text", "role": "title", "content": "AI Layout Systems" },
        { "type": "text", "role": "subtitle", "content": "Design meets automation" }
      ]
    }
  ],
  "designIntent": {
    "paletteCategory": "corporate",
    "fontCategory": "modern",
    "iconTheme": "material-symbols"
  }
}
4. Layout Planner (🔥 NEW CRITICAL LAYER)
4.1 Role

Converts semantic sections → spatial zones

NO components.

NO JSON tree.

ONLY positioning logic.

4.2 Output
Layout Blueprint
4.3 Responsibilities
assign rowStart per section
enforce 12×24 constraints
define visual flow
define layout pattern per section
ensure no overlap zones
4.4 Example
{
  "canvas": "12x24",
  "zones": [
    {
      "sectionId": "hero",
      "rowStart": 1,
      "rowSpan": 14
    },
    {
      "sectionId": "footer",
      "rowStart": 15,
      "rowSpan": 10
    }
  ]
}
4.5 Why this layer exists

It prevents:

LLM guessing layout during JSON generation
inconsistent nested positioning
overlapping sections
5. Agent 2 — Section Compiler
5.1 Role

Builds one section at a time

NOT full layout.

5.2 Input
{
  "sectionId": "hero",
  "grid": { "rows": 14, "cols": 12 },
  "blocks": [...]
}
5.3 Output
SectionNode
5.4 Responsibilities
convert blocks → cards/components
enforce stat card structure
enforce icon rules
place elements in subgrid
ensure local validity
5.5 Critical Rule

Agent 2 NEVER sees full canvas.

Only:

one section
one subgrid
5.6 Stat Card Rule
Row 1–2 → icon  
Row 3 → value  
Row 4 → label
5.7 Output Example
{
  "id": "hero",
  "type": "section",
  "children": [
    {
      "id": "hero-title",
      "type": "component",
      "grid": { "colStart": 1, "colSpan": 12, "rowStart": 2, "rowSpan": 4 }
    }
  ]
}
6. Validator Engine (NON-LLM)
6.1 Role

Ensures correctness deterministically.

6.2 Responsibilities
check grid overflow
check overlaps
check missing fields
validate icon prefix rules
validate stat structure
ensure rowSpan sum ≤ 24
6.3 Output
pass / fail
error list
auto-fix suggestions
6.4 IMPORTANT

This is NOT an LLM layer

It must be:

rule engine
schema validator
constraint checker
7. Component Knowledge System (VERY IMPORTANT)
7.1 Problem

LLM does not reliably remember:

how text behaves
how cards are structured
icon rules
layout constraints
7.2 Solution: Component Registry Tools

Instead of embedding rules in prompts, expose tools:

get_component_spec("card")
{
  "allowedChildren": ["icon", "text"],
  "layoutRule": "vertical",
  "requiredOrder": ["icon", "value", "label"]
}
get_component_spec("text")
{
  "roles": ["title", "subtitle", "body", "stat"],
  "alignmentRules": "inherits grid cell"
}
get_layout_rules()
grid constraints
nesting rules
spacing rules
stat card rules
7.3 Why this matters

This reduces:

hallucinated structure
prompt size
JSON errors
retry loops
8. Nested Layout Handling Strategy
8.1 Problem

Nested JSON is where failures happen:

overlapping subgrids
incorrect row indexing
broken hierarchy
8.2 Solution: Recursive Compilation

Instead of full tree generation:

compile(section)
   → compile children only
   → return section node

repeat per section
8.3 Rule
Level	Grid system
Root canvas	12×24
Section	local subgrid
Nested section	local subgrid
Card	4-row internal system
9. Cost Optimization Strategy
9.1 Problem

Large JSON (20k tokens) is expensive and unstable.

9.2 Solution
Reduce LLM workload:
Agent 1 → small semantic output
Planner → no LLM (optional rule engine)
Agent 2 → per-section only
Validator → deterministic
9.3 Token reduction techniques
no full-tree generation
no repeated layout reasoning
tool-based schema lookup
section-level execution
10. Failure Handling System
10.1 Types of failures
Failure	Fix
invalid JSON	section retry
overlap	validator fix
missing field	auto-inject default
icon mismatch	re-map icon
10.2 Retry strategy
retry only failed section
max 3 retries per section
fallback to deterministic compiler
11. Why your previous system failed
Root causes:
Agent does too much work
No spatial planner layer
No deterministic validator
No component knowledge system
Full JSON generation (too large)
Nested structure not isolated
12. Final System Summary
Correct mental model:

You are NOT generating JSON
You are compiling a visual program

Pipeline:
Agent 1 → meaning
Planner → space
Agent 2 → structure (per section)
Validator → correctness
Frontend → rendering
13. Expected Outcome

With this architecture you achieve:

✔ near-zero invalid JSON
✔ predictable layouts
✔ consistent design quality
✔ lower token cost
✔ scalable 20k+ layouts
✔ stable nesting system
