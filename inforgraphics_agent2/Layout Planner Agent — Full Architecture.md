Layout Planner Agent — Full Architecture (Naplinc AI Layout Engine)

The Layout Planner is the most important architectural layer in your system.

It is the bridge between:

semantic storytelling
spatial composition

Without this layer, the Section Compiler must “think about design while generating JSON,” which is exactly why large invalid layouts happen.

1. What the Layout Planner Actually Is

The Layout Planner is:

A lightweight spatial reasoning agent that converts narrative structure into deterministic canvas zoning.

It does NOT generate UI components.

It does NOT generate nested JSON trees.

It does NOT generate cards/text/icon nodes.

It ONLY decides:

where sections live
how much space they receive
what visual hierarchy each section gets
what internal layout pattern should be used
2. Why This Layer Exists

Before this layer:

Agent 1
   ↓
Agent 2 tries to:
- understand narrative
- design composition
- allocate rows
- avoid overlaps
- create hierarchy
- generate nested JSON
- validate structure
ALL AT ONCE

This overloads the LLM.

Result:

overlap errors
broken nesting
invalid JSON
bad scan flow
inconsistent spacing
retry loops

After adding Layout Planner:

Agent 1
  ↓
Layout Planner
  ↓
Agent 2 (section-only compiler)

Now responsibilities are separated correctly.

3. What the Layout Planner Receives

Input from Agent 1:

{
  "archetypeId": "announcement_stats",
  "memorySentence": "AI reduces design time by 10x",
  "sections": [
    {
      "id": "hero",
      "rowSpanHint": 14,
      "purpose": "Hook viewer",
      "narrativeRole": "hook",
      "blocks": [...]
    },
    {
      "id": "footer",
      "rowSpanHint": 10,
      "purpose": "Closure",
      "narrativeRole": "closure"
    }
  ]
}

This is semantic structure only.

No coordinates yet.

4. What the Layout Planner Produces

It outputs a:

Spatial Blueprint

Example:

{
  "canvas": {
    "columns": 12,
    "rows": 24
  },
  "zones": [
    {
      "sectionId": "hero",
      "rowStart": 1,
      "rowSpan": 14,
      "priority": 1,
      "layoutPatternId": "hero_title_subtitle_stats",
      "visualWeight": "high",
      "scanBehavior": "top-focus",
      "nestedZones": [
        {
          "id": "hero-main-copy",
          "rowStart": 1,
          "rowSpan": 8
        },
        {
          "id": "hero-stats-band",
          "rowStart": 10,
          "rowSpan": 4
        }
      ]
    },
    {
      "sectionId": "footer",
      "rowStart": 15,
      "rowSpan": 10,
      "priority": 2,
      "layoutPatternId": "footer_body",
      "visualWeight": "low"
    }
  ]
}
5. What the Layout Planner LLM Actually Does

This is critical.

The Layout Planner is NOT generating UI.

It is performing:

Spatial reasoning only.
6. Core Job of the Planner

The planner answers:

A. Section Ordering

Example:

hook
↓
proof
↓
closure
B. Vertical Allocation

Example:

Hero = 14 rows
Footer = 10 rows
C. Visual Weight Distribution

Example:

Hero = dominant
Footer = quiet
D. Internal Spatial Zones

Example:

Hero:
- title zone
- subtitle zone
- stats zone
E. Scan Path

Example:

Title
↓
Subtitle
↓
Stats
↓
Footer
7. Why the Planner Can Use a SMALL LLM

Because it is NOT generating giant JSON.

It only outputs:

coordinates
zones
hierarchy metadata

Tiny output.

Usually:

1k–2k tokens max.

The Planner Is NOT a JSON Generator

This is VERY IMPORTANT.

Bad architecture:

LLM generates giant nested structure directly

Correct architecture:

LLM generates layout decisions only

Then deterministic systems assemble structure.

10. Planner Internal Architecture
A. Input Processor

Receives:

- sections
- archetype
- narrative roles
- rowSpanHints
- visual intent
B. Spatial Reasoning Engine (LLM)

Determines:

- ordering
- section dominance
- spacing
- scan flow
- nested bands
C. Rule Engine

Deterministic constraints:

sum(rows) <= 24
no overlap
valid ordering
D. Blueprint Generator

Outputs:

zones[]

ONLY.

11. Nested Zone Planning

This is where the planner becomes powerful.

Example:

Instead of Agent 2 guessing:

Where should KPI cards go?

Planner already defines:

{
  "id": "hero-stats-band",
  "rowStart": 10,
  "rowSpan": 4
}

Now Agent 2 only fills the zone.

Huge difference.

12. Why This Reduces Errors MASSIVELY

Without planner:

Agent 2:
- designs
- reasons
- places
- structures
- validates

Too much cognitive load.

With planner:

Planner → space decisions
Compiler → structure generation

This separation is the key.

13. Planner Output Should Be VERY STRICT

Planner should NEVER output arbitrary prose.

Use structured schema only.

Example:

{
  "zones": [...]
}

NOT:

Maybe the hero should be bigger...
14. Planner Prompt Philosophy

The prompt should say:

You are NOT generating UI.

You are allocating visual territory on a 12×24 grid.

Your job is to:
- create hierarchy
- preserve scan flow
- allocate breathing room
- assign section dominance

You produce:
- section zones
- nested zones
- visual weights
- layout patterns

You NEVER generate components/cards/text nodes.
15. Deterministic Parts (IMPORTANT)

The planner should NOT calculate everything.

Deterministic engine handles:

Example:
cursor = 1

hero:
  rowStart = 1
  rowSpan = 14

footer:
  rowStart = 15

The LLM only decides:

hero should dominate
footer should be calm
16. BEST HYBRID ARCHITECTURE

This is what you should build.

LLM decides:
hierarchy
emphasis
scan flow
layout pattern
nested zones
Deterministic code decides:
actual cursor math
overlap checks
row calculations
bounds
normalization

This is the ideal architecture.

17. Recommended Planner Output Schema
{
  "version": 1,
  "canvas": {
    "columns": 12,
    "rows": 24
  },
  "flow": {
    "direction": "vertical",
    "scanPattern": "Z"
  },
  "zones": [
    {
      "sectionId": "hero",
      "priority": 1,
      "visualWeight": "high",
      "layoutPatternId": "hero_title_subtitle_stats",
      "rowSpan": 14,
      "nestedZones": [
        {
          "id": "title-band",
          "purpose": "primary-hook",
          "rowStart": 2,
          "rowSpan": 4
        },
        {
          "id": "subtitle-band",
          "purpose": "supporting-copy",
          "rowStart": 6,
          "rowSpan": 2
        },
        {
          "id": "stats-band",
          "purpose": "proof-row",
          "rowStart": 10,
          "rowSpan": 4
        }
      ]
    }
  ]
}
18. Relationship Between Planner and Agent 2

Planner says:

Hero stats band:
rows 10–13

Agent 2 says:

Place 3 KPI cards in that zone

Planner defines:

territory

Compiler defines:

structure
19. THIS Is the Most Important Architectural Shift

You are NOT building:

AI JSON generator

You are building:

AI Visual Compiler

Pipeline:

Meaning
  ↓
Spatial Planning
  ↓
Structural Compilation
  ↓
Validation
  ↓
Rendering

That mindset changes everything.

20. Final Recommended Architecture
USER
 ↓
AGENT 1 (semantic strategist)
 ↓
LAYOUT PLANNER (spatial zoning)
 ↓
SECTION COMPILER (per-section structure)
 ↓
VALIDATOR ENGINE
 ↓
PATCH/FIX LOOP
 ↓
FINAL LayoutDocument
 ↓
FRONTEND RENDERER

This architecture is scalable, cheaper, more stable, and dramatically more accurate than full-tree generation.
