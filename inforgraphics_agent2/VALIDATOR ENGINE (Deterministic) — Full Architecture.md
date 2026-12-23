VALIDATOR ENGINE (Deterministic) — Full Architecture

This is NOT an LLM.

It is a rule-based spatial correctness system that guarantees your LayoutCompiler output is safe, renderable, and UI-consistent.

0. Core Purpose

The Validator Engine is the final gatekeeper of your system.

It ensures:

✅ Grid correctness (12×24 constraints)
✅ No overlaps anywhere in the tree
✅ Proper nesting integrity
✅ Component structural correctness (card/text/icon rules)
✅ Icon validity
✅ Design system consistency (optional enforcement)
✅ Schema compliance (strict JSON shape)

👉 It does NOT “design”
👉 It does NOT “interpret meaning”
👉 It ONLY enforces rules

1. Position in System Architecture
Agent 1 (Strategy)
      ↓
Layout Planner (Zones only)
      ↓
Section Compiler (per section JSON)
      ↓
VALIDATOR ENGINE  ← YOU ARE HERE
      ↓
Retry / Fix loop (section-level)
      ↓
Final LayoutDocument
2. Core Design Philosophy
2.1 Deterministic > Intelligent

No LLM logic. Only:

arithmetic
tree traversal
constraint checking
schema validation
2.2 Fail Fast Strategy

The validator should:

stop at first critical error OR
return structured error list (preferred)
2.3 Section-level validation only

Important for cost + scalability:

✔ Validate per section
✔ Not full JSON (unless final merge step)

3. Validator Input / Output
Input
validate_layout_document({
  document,
  mode: "section" | "full"
})
Output
{
  "valid": false,
  "errors": [
    {
      "code": "OVERFLOW",
      "path": "hero.hero-stats.stat-2",
      "message": "colStart + colSpan exceeds grid width",
      "severity": "critical"
    }
  ],
  "warnings": []
}
4. Validator Subsystems (CORE MODULES)

You should implement this as 5 independent rule engines

4.1 Grid Constraint Engine (MOST IMPORTANT)
Responsibilities
enforce 12-column rule
enforce 24-row canvas rule
enforce subgrid bounds
detect overflow
Rules
Column rule
colStart >= 1
colStart + colSpan - 1 <= parent.columns
Row rule
rowStart >= 1
rowStart + rowSpan - 1 <= parent.rows
Nested rule

Each level is local:

Level	Grid Scope
root	12×24
section	its subgrid
card	4×4 internal grid
component	inherits parent
Output errors
{
  "code": "GRID_OVERFLOW",
  "path": "hero.hero-title",
  "details": "rowSpan exceeds section height"
}
4.2 Collision Detection Engine
Problem it solves:

LLM often overlaps components.

Algorithm (simple scan-line or occupancy map)

For each parent grid:

gridMap[row][col] = occupied | empty

When placing node:

check all cells
if any occupied → ERROR
Error
{
  "code": "OVERLAP",
  "path": "hero.stat-1",
  "message": "overlaps with hero.stat-2"
}
4.3 Schema Structure Validator

Ensures JSON shape correctness.

Checks:
required fields exist:
id
type
grid
correct node hierarchy:
root → section only
section → card/component/section
card → component only
Example failure:
{
  "code": "INVALID_NODE_TREE",
  "message": "component cannot have children"
}
4.4 Component Contract Validator (VERY IMPORTANT)

This enforces your UI system rules.

Card rule (your system-critical logic)

Every stat card MUST follow:

Row	Content
1–2	icon
3	value
4	label
Validation checks:
missing icon → FAIL
wrong order → FAIL
multiple stat values → FAIL
Error:
{
  "code": "CARD_STRUCTURE_INVALID",
  "path": "stat-1",
  "message": "icon must occupy row 1–2"
}
4.5 Icon Validation Engine

Ensures:

prefix exists (material-symbols, etc.)
icon name exists in registry
no invented icons
Example:
{
  "code": "INVALID_ICON",
  "path": "hero.stat-2.icon",
  "message": "icon 'grid-fast' not found in material-symbols"
}
5. Full Validation Pipeline
validate(document):

  1. schemaCheck(document)
  2. for each section:
        gridCheck(section)
        collisionCheck(section)
        componentCheck(section)
        iconCheck(section)

  3. if full-mode:
        globalOverlapCheck()

  4. return result
6. Validation Modes
6.1 Section Mode (FAST ⚡)

Used by Agent 2 loop:

✔ single section only
✔ local grid checks
✔ fast failure feedback

6.2 Full Mode (FINAL CHECK)

Used before frontend render:

✔ entire document
✔ cross-section collision
✔ final safety net

7. Fix Strategy Layer (VERY IMPORTANT)

Validator should NOT just fail.

It should suggest fixes:

{
  "fixes": [
    {
      "type": "SHIFT_DOWN",
      "path": "hero.subtitle",
      "reason": "row overlap",
      "suggestedRowStart": 7
    }
  ]
}
8. Auto-Recovery System (Critical for your retry problem)

Instead of re-generating full JSON:

ONLY fix broken nodes
failed section → fix only that section → revalidate
9. Performance Optimization

To keep cost LOW:

DO NOT:
run LLM in validator
regenerate layout
re-plan sections
DO:
tree traversal O(n)
grid occupancy matrix
schema validation (Zod / JSON schema)
early exit
10. Why your system fails without this layer

Without validator:

❌ overlapping cards
❌ broken nesting
❌ invalid icon names
❌ row overflow
❌ inconsistent stat structure
❌ silent UI glitches

👉 LLM cannot reliably self-correct spatial logic

11. Recommended Tech Implementation
Core stack:
Zod (schema validation)
Custom grid engine (2D matrix)
Tree walker (DFS)
Rule engine (pure functions)
12. Final Mental Model

Think of this system like a compiler:

Layer	Analogy
Agent 1	Code writer (high-level logic)
Planner	Memory allocator
Agent 2	Function compiler
Validator	Compiler error checker
Frontend	CPU execution
13. Final Output Role

Validator answers ONLY:

✔ valid
❌ invalid
🔧 suggested fix

No creativity. No design. No interpretation. 
