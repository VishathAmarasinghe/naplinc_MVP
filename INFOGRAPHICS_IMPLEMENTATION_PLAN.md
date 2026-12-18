# LinkedIn Infographics Generator — Implementation Plan (Revised)

This plan is aligned with `inforgraphics_idea.txt`, `inforgraphic_saas.txt`, and **what is already built** in `inforgraphics_frontend` / `inforgraphics_backend`.

**North star:** User enters a prompt → AI outputs a **validated layout JSON** → your app **renders it precisely** on a 1:1 or 4:5 canvas. No pixels from the LLM.

**MVP rule:** Prove **prompt → JSON → canvas** end-to-end first. **Projects, Postgres CRUD, and export** come after the core loop is trustworthy.

---

## 1. What the product actually is

From your ChatGPT notes (`inforgraphic_saas.txt`), you are building an **AI Layout Compiler**, not a template filler or image generator.

```mermaid
flowchart LR
  Prompt[User prompt] --> AI[LLM layout planner]
  AI --> JSON[Layout document JSON]
  JSON --> Validate[Zod + constraints]
  Validate --> Compile[Layout engine]
  Compile --> Render[Canvas renderer]
```

| Layer | Who | Output |
|--------|-----|--------|
| **AI** | LLM (LangGraph) | Semantic **layout tree**: sections, nested rows/columns/grids, `rowSpan` / `colSpan`, content refs |
| **Engine** | Your code (no LLM) | **Render model**: absolute `bbox`, font sizes, colors, overflow handling |
| **Renderer** | React canvas | DOM/SVG (later PNG export) drawn exactly from render model |

**Invariant:** LLM never outputs `x`, `y`, `width`, `height` in pixels.

**Grid model (your chosen direction):**

- **Horizontal:** fixed **12 columns** inside safe area (LinkedIn infographic standard).
- **Vertical:** **sections** allocated on a global row grid (e.g. 24 rows), then **recursive subgrids** inside each section (hero → title row → subtitle row → comparison row → left card / arrow / right card → icon sub-rows, etc.).
- This matches your hero example: *“3 main rows → subdivide row 2 into sub-rows → 6 sub-rows × 4 columns for left card…”*

**Canvases (v1):** `linkedin_1_1` (1080×1080), `linkedin_4_5` (1080×1350).

---

## 2. Current status (honest)

What exists today is a **good shell and a Phase-0.5 pipeline**, not yet the full layout-tree product.

| Area | Status | Gap vs final goal |
|------|--------|-------------------|
| **Frontend shell** | ✅ Done | 3-column UI, themes, zoom, post type, chat drawer |
| **Canvas preview** | ✅ Basic | Renders `CompiledLayout` boxes + text; not full node types (icons, arrows) |
| **Backend** | ✅ Running | Express, Prisma, Postgres — **optional for MVP** |
| **Content planner** | ✅ Basic | Produces `ContentPlan` (sections + text blocks), not a **layout tree** |
| **Layout engine** | 🟡 Archetype | Fixed templates per section type; **not** recursive LLM-driven subdivision |
| **Layout JSON contract** | 🟡 Split | `ContentPlan` + implicit archetype layout; need **single `LayoutDocument`** |
| **Precise render** | 🟡 Partial | Text works; backend hardcodes some styles; no icon/arrow components |

**Conclusion:** You have the **editor chassis**. Next priority is **one JSON schema + compiler + renderer** that match what the LLM will produce, tested with fixtures **before** more product features.

---

## 3. Target JSON contract (single source of truth)

Version everything as `schemaVersion: 1`. The LLM should output (or nearly output) this shape; the engine fills in geometry.

### 3.1 `LayoutDocument` (what AI + API return)

```ts
type LayoutDocument = {
  schemaVersion: 1;
  meta: {
    title: string;
    canvasPreset: "linkedin_1_1" | "linkedin_4_5";
  };
  /** Top-level: stack of sections inside safe area */
  root: LayoutNode;
};

type LayoutNode = {
  id: string;
  type: "stack" | "section" | "row" | "column" | "grid" | "component";
  /** Placement inside parent grid (parent must define subgrid) */
  grid?: {
    colStart: number;  // 1-based
    colSpan: number;
    rowStart: number;
    rowSpan: number;
  };
  /** When this node is a container, children use this subgrid */
  subgrid?: { columns: number; rows: number };
  layout?: "row" | "column";  // flex direction for flow children
  gap?: number;               // rhythm token index (engine maps to px)
  /** Only for type === "component" */
  component?: {
    kind: "text" | "icon" | "image" | "arrow" | "shape" | "spacer";
    role?: "title" | "subtitle" | "body" | "stat" | "label";
    content?: string;
    iconId?: string;
    align?: "left" | "center" | "right";
  };
  children?: LayoutNode[];
};
```

### 3.2 `RenderDocument` (what the canvas consumes)

Produced only by the layout engine — frontend should not guess geometry.

```ts
type RenderDocument = {
  schemaVersion: 1;
  canvas: { widthPx: number; heightPx: number; preset: string };
  nodes: RenderNode[];
  warnings: string[];
};

type RenderNode = {
  id: string;
  kind: "text" | "icon" | "image" | "arrow" | "shape" | "container";
  bbox: { x: number; y: number; width: number; height: number };
  zIndex: number;
  styles: Record<string, string | number>;
  payload: { text?: string; iconId?: string; src?: string };
};
```

### 3.3 MVP API (no projects)

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/api/generate` | `{ prompt, canvasPreset? }` → `{ layoutDocument, renderDocument }` |
| `POST` | `/api/compile` | `{ layoutDocument }` → `{ renderDocument }` (no LLM; for fixtures/debug) |
| `GET` | `/health` | Health |

Projects (`/api/projects/*`) remain in codebase but are **not required** for MVP testing.

---

## 4. Revised phases (build order)

Phases follow `inforgraphic_saas.txt` (archetypes → recursive subdivision → full AI planning), but **reordered for your MVP**: engine + renderer first, then AI, then persistence.

---

### Phase A — Layout engine + precise renderer (no AI, no DB) — **NEXT**

**Goal:** Given a hand-written `LayoutDocument` JSON file, the canvas renders it **accurately**. Proves the product core.

#### Backend

- [ ] Define `LayoutDocument` + `RenderDocument` Zod schemas (`src/types/layoutDocument.ts`)
- [ ] **Recursive layout compiler**
  - Walk tree: assign safe area → section `rowSpan` on global 12×24 → recurse into `subgrid`
  - Map `grid.colStart/colSpan/rowStart/rowSpan` → pixel `bbox`
  - Constraint checks: children fit parent; min cell size; emit `warnings[]`
- [ ] **Typography + overflow** on text components (scale down, ellipsis, line clamp)
- [ ] `POST /api/compile` only
- [ ] Golden fixtures: `fixtures/hero-comparison.json`, `fixtures/stats-footer.json` + snapshot tests on bboxes

#### Frontend

- [ ] **Renderer v2:** consume `RenderDocument` (not legacy `CompiledLayout` only)
- [ ] Node kinds: `container`, `text` (required); stub `icon`, `arrow` (placeholder boxes)
- [ ] **Debug panel:** paste JSON → Compile → Render (dev route or sidebar tab)
- [ ] Load fixture button: “Load sample layout” (no backend needed for static JSON)

**Exit criteria:** Fixture JSON matches a designed screenshot within safe tolerance; grid overlay aligns with compiled cells.

**Reuses:** `CanvasStage`, `GridOverlay`, theme tokens — keep as-is.

---

### Phase B — Prompt → layout JSON (single-shot AI) — **MVP**

**Goal:** User prompt → LLM outputs `LayoutDocument` → compile → canvas updates. **No project save.**

#### Backend

- [ ] **One LangGraph** (or structured-output chain): `parsePrompt` → `planLayoutTree` → `attachContent` → `validateDocument` → `compile`
- [ ] System prompt teaches: 12-col grid, recursive rows, section types, component kinds — **no pixels**
- [ ] `POST /api/generate` returns `{ layoutDocument, renderDocument, warnings }`
- [ ] Fallback: if no `OPENAI_API_KEY`, return fixture JSON keyed off prompt keywords
- [ ] Repair node: on Zod/constraint failure, retry once with error feedback

#### Frontend

- [ ] Simplify left sidebar for MVP: **prompt** + **post type** + **Generate** (hide project list or demote to “Samples”)
- [ ] On Generate: call `/api/generate` → store `layoutDocument` + `renderDocument` in Zustand (not Postgres)
- [ ] Optional: JSON debug tab (readonly tree + warnings)
- [ ] Remove hard dependency on `projectStore` → `layoutStore` for session state

**Exit criteria:** 5–10 diverse prompts produce readable infographics on canvas without manual JSON editing.

**Migrates from today:** Replace `ContentPlan` + archetype-only path with `LayoutDocument` path; keep old code behind flag until cutover.

---

### Phase C — Recursive AI layout (constraint-guided) — **Product differentiation**

**Goal:** LLM freely subdivides space (your hero / car-van-apple-phone example), not only archetype slots.

Matches `inforgraphic_saas.txt` **Phase 2 + 3**.

#### Backend

- [ ] Split or extend graph: optional **layout planner** pass after content sketch
- [ ] Validator: subgrid bounds, max depth, max nodes, icon count per row
- [ ] **Spatial balancer:** empty columns/rows redistribution heuristics
- [ ] Compiler upgrades: `layout: row | column` flow, `gap` rhythm scale (8px baseline)

#### Frontend

- [ ] Render: real **icons** (Lucide map), **arrows**, card backgrounds
- [ ] Show compile warnings in UI
- [ ] “Regenerate layout” vs “Regenerate copy” actions

**Exit criteria:** Same brief with different density (short vs long title) changes row spans without breaking canvas.

---

### Phase D — Archetypes as LLM hints (not hardcoded geometry)

**Goal:** Archetypes become **patterns in the prompt + few-shot examples**, not fixed backend templates.

Matches `inforgraphic_saas.txt` **Phase 1** philosophically, but **after** free subdivision works.

- [ ] Library of 5–6 JSON few-shots: hero, comparison, feature_grid, stats, footer, cta
- [ ] LLM picks pattern + customizes subtree
- [ ] Engine still owns all measurements

---

### Phase E — Product layer (later)

Only after Phase B is stable.

| Feature | Notes |
|---------|--------|
| **Projects + Postgres** | Already scaffolded; wire when users need history |
| **Editor** | Layer list, inline edit, undo (partial today) |
| **Export PNG** | Puppeteer or canvas rasterize |
| **Chat → generate** | Wire assistant to `/api/generate` |
| **Auth / billing** | Naplinc integration |

---

## 5. Architecture vs ChatGPT phases

| `inforgraphic_saas.txt` | This plan | Notes |
|-------------------------|-----------|--------|
| Engine first | **Phase A** | “Deterministic layout engine FIRST” — explicit |
| Phase 1 — archetypes | **Phase D** | Deferred; use fixtures in A, AI in B |
| Phase 2 — recursive subdivision | **Phase A + C** | Compiler in A; AI-driven in C |
| Phase 3 — dynamic AI layout | **Phase B + C** | Full prompt → tree |
| LLM never outputs pixels | **§3 invariant** | Enforced at compile boundary |
| Two AI layers (content + layout) | **Phase B** optional split | Start as **one** graph; split if quality needs it |

---

## 6. What to stop doing (for now)

| De-prioritize | Why |
|---------------|-----|
| New project CRUD features | Not needed to prove core loop |
| Prisma required for dev | In-memory session state is enough |
| Layout planner before compiler | Engine must understand JSON first |
| PNG export | After render is correct |
| Full Figma-style editor | After generate works |
| More section archetypes in code | Move to few-shot JSON examples |

---

## 7. Frontend structure (MVP-focused)

```
inforgraphics_frontend/
├── components/infographics/
│   ├── canvas/
│   │   ├── CanvasStage.tsx          ✅ keep
│   │   ├── CanvasRenderer.tsx       ← NEW (RenderDocument)
│   │   ├── GridOverlay.tsx          ✅ keep
│   │   └── LinkedInPostTypeSelector ✅ keep
│   ├── generator/
│   │   ├── PromptPanel.tsx          ← simplify from GeneratorBriefForm
│   │   └── LayoutDebugPanel.tsx     ← paste JSON / warnings
│   └── layout/
│       ├── EditorShell.tsx          ✅ keep
│       └── EditorTopbar.tsx          ✅ keep
├── stores/
│   └── layoutSessionStore.ts        ← replace project-centric flow for MVP
└── types/
    ├── layoutDocument.ts            ← NEW contract
    └── renderDocument.ts
```

---

## 8. Backend structure (MVP-focused)

```
inforgraphics_backend/
├── src/
│   ├── types/
│   │   ├── layoutDocument.ts        ← NEW (LLM contract)
│   │   └── renderDocument.ts        ← NEW (canvas contract)
│   ├── modules/
│   │   ├── layoutEngine/
│   │   │   ├── compileDocument.ts   ← recursive compiler (replace archetype-only)
│   │   │   ├── constraints.ts
│   │   │   └── typography.ts        ✅ extend
│   │   ├── agents/
│   │   │   └── layoutGenerator/     ← prompt → LayoutDocument
│   │   └── generate/
│   │       └── generate.routes.ts   ← POST /api/generate, /api/compile
│   └── fixtures/                    ← hand-authored LayoutDocument JSON
└── prisma/                          ← idle until Phase E
```

---

## 9. Progress summary (updated)

| Phase | Status | Priority |
|-------|--------|----------|
| Shell (editor UI, themes, zoom) | ✅ Done | Maintain |
| Old path (ContentPlan + archetypes + projects) | ✅ Done | **Replace** in Phase A–B |
| **A — Compiler + renderer + fixtures** | ⬜ Not started | **P0 — start here** |
| **B — Prompt → JSON → render** | ⬜ Not started | **P0 — MVP** |
| **C — Recursive AI layout** | ⬜ Not started | P1 |
| **D — Archetype few-shots** | ⬜ Not started | P1 |
| **E — Projects, export, polish** | 🟡 Scaffolded | P2 |

---

## 10. Immediate next steps (this week)

1. **Define `LayoutDocument` Zod schema** and 1 fixture (`hero + comparison` with nested subgrid matching your ChatGPT hero example).
2. **Build `compileDocument()`** recursive compiler; unit test bbox snapshots.
3. **Add `CanvasRenderer`** for `RenderDocument` on the frontend.
4. **Add dev “Compile fixture” button** — no projects, no generate yet.
5. **Then** wire `POST /api/generate` with one LangGraph producing `LayoutDocument`.

---

## 11. Success criteria for your stated final goal

> *Once the user enters a prompt describing what they need, AI generates accurate JSON and it clearly renders in our application.*

You have achieved this when:

1. **Accuracy** — Generated `LayoutDocument` passes schema + constraint validation ≥95% on a test prompt set.
2. **Fidelity** — `RenderDocument` visually matches intent (sections, comparison cards, icons placeholders, hierarchy).
3. **Stability** — Re-run same prompt → structurally similar layout (content may vary).
4. **No pixels in LLM output** — Grep LLM JSON for `x`, `y`, `width`, `height` → always empty.
5. **Latency** — Acceptable single-shot generate <30s for MVP.

Projects, chat integration, and export are **success criteria for launch**, not for the first working demo.

---

## 12. How to run (current stack)

```bash
# Backend (optional for Phase A fixtures via API)
cd inforgraphics_backend && npm run dev

# Frontend
cd inforgraphics_frontend && npm run dev
```

---

*This document supersedes the earlier phase numbering (0–6). Use Phase A–E for new work. Update checkboxes as phases complete.*
