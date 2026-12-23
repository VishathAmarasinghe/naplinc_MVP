# Infographics System Architecture (End-to-End)

This document describes the current infographic generation system architecture: **frontend HTML iframe editor**, **backend LLM-driven pipeline**, **template catalogs**, **SSE streaming protocol**, and **Agent tools** (inputs/outputs).

It is intended for architecture review and implementation alignment.

---

## 1. High-Level Overview

### 1.1 What the system produces

The system produces a final **composed iframe document**:

- **`html`**: a complete artboard document (header + body + footer) suitable for injection into an iframe `srcdoc`.
- **`css`**: all CSS required to render the document (artboard + header/footer + body wrapper + **card/diagram shared + template CSS**).

The editor route `/` (HTML editor) loads this into a fixed-size canvas:

- `linkedin_1_1`: **1080×1080**
- `linkedin_4_5`: **1080×1350**

---

## 2. Core Components

### 2.1 Backend (LLM agents + composition)

- **Agent 1: Content Strategist**
  - **Responsibility**: turns a `UserBrief` into a structured `ContentPlan` (schemaVersion 2), selects design system ids (palette + fonts), and produces a legacy bridging `StrategistHandoff`.
  - **Entrypoints**:
    - `inforgraphics_backend/src/modules/agents/contentStrategist/agent.ts`
    - `inforgraphics_backend/src/modules/agents/contentStrategist/streamContentStrategist.ts`

- **Agent 2: Body Composer**
  - **Responsibility**: chooses concrete templates (cards/diagrams/headers/footers), previews them, binds slots, assembles `PostDesignSpec`, validates body HTML/CSS, composes the final document.
  - **Entrypoints**:
    - `inforgraphics_backend/src/modules/agents/bodyComposer/agent.ts`
    - `inforgraphics_backend/src/modules/agents/bodyComposer/streamBodyComposer.ts`

- **Template rendering and composition**
  - Header/footer preview tools return wrapper fragments that include semantic tags (e.g. `<header ... data-section="header">`).
  - Final composition merges header + body + footer into a full artboard:
    - `inforgraphics_backend/src/modules/templates/composePostDocument.ts`

### 2.2 Frontend (HTML iframe editor)

- **Run orchestration store**: receives SSE pipeline events and applies output to the HTML canvas:
  - `inforgraphics_frontend/stores/generationSessionStore.ts`

- **HTML canvas state**: the editor’s source-of-truth for `html`, `css`, preset, and design overrides:
  - `inforgraphics_frontend/stores/htmlCanvasSessionStore.ts`

- **Apply post design**: updates theme (palette/fonts) then applies composed doc:
  - `inforgraphics_frontend/lib/agentsV2/applyPostDesign.ts`

- **Design sync into iframe**: generates override CSS variables + font links:
  - `inforgraphics_frontend/hooks/useHtmlDesignSync.ts`
  - `inforgraphics_frontend/lib/htmlCanvas/buildIframeSrcdoc.ts` (injects `designOverrideCss` + font link)

---

## 3. Runtime Pipeline (Sequence)

The live run is streamed as **SSE events** from backend to frontend. The frontend reduces events into state and applies output into the iframe canvas.

### 3.1 End-to-end sequence

```mermaid
sequenceDiagram
  participant UI as Frontend HTML Editor (/)
  participant Store as generationSessionStore
  participant A1 as Agent 1 (Content Strategist)
  participant A2 as Agent 2 (Body Composer)
  participant Templates as Template Catalog + Renderer

  UI->>Store: startRun(UserBrief)
  Store->>A1: streamContentStrategist(brief) over SSE
  A1-->>Store: run_started + assistant_delta + tool_call_* ...
  A1-->>Store: content.planned (when finalize_content_plan succeeds)
  A1-->>Store: handoff_complete { contentPlan, handoff }
  Store->>UI: applyContentPlanDesign(contentPlan) (theme stores)

  Store->>A2: streamBodyComposer({ contentPlan }) over SSE
  A2-->>Store: template.selected / template.preview.completed / body.validation.completed ...
  A2-->>Store: post_design.ready { postDesign }
  A2-->>Store: composition.document.ready { html, css, postDesign }
  Store->>UI: applyPostDesign({ document, postDesign, contentPlan })
  UI->>UI: htmlCanvasSessionStore.applyComposedDocument(...)
  UI->>UI: iframe srcdoc rebuild (with designOverrideCss + fontLinkHref)
```

---

## 4. Data Contracts (Key Schemas)

### 4.1 UserBrief (Agent 1 input)

`UserBrief` is provided by the UI and stored in the strategist run context.
It includes:

- `topic` (required)
- `bullets` (optional)
- `audience` (optional)
- `tone` (optional)
- `canvasPreset` (required)

Relevant schema reference:
- `inforgraphics_backend/src/modules/agents/contentStrategist/schemas/strategistHandoff.schema.ts` (exports `userBriefSchema`)

### 4.2 ContentPlan (Agent 1 output, Agent 2 input)

Schema:
- `inforgraphics_backend/src/modules/agents/contentStrategist/schemas/contentPlan.schema.ts`

Key fields:

- `schemaVersion: 2`
- `canvasPreset`
- `title`
- `designSystem`:
  - `colorPresetId`, `colorPresetName`
  - `fontComboId`, `fontComboLabel`
- `sections[]`:
  - `band`: `header | body | footer`
  - `layoutIntent` (plain English, required)
  - `content` (JSON object; **no HTML**)
  - `templateHints` (optional): `{ registry, infoFormat?, diagramType?, itemCount?, notes? }`

### 4.3 PostDesignSpec (Agent 2 output)

Accepted by:
- `finalize_post_design` tool: `inforgraphics_backend/src/modules/agents/bodyComposer/tools/finalizeAndComposeTools.ts`

Shape (simplified):

- `schemaVersion: 2`
- `preset`
- `canvas` (auto-filled if missing)
- `header`: `{ source: "template", templateId, slots }`
- `body`: `{ html, css }`
- `footer`: `{ source: "template", templateId, slots }`
- `bodyComposition` (recommended): rows + cells, each with `{ registry, templateId, slots }`

### 4.4 ComposedPostDocument (final iframe payload)

Produced by:
- `composePostDocument(...)` in backend

Delivered to frontend in event:
- `composition.document.ready` (Body Composer SSE)

Consumed by:
- `applyPostDesign(...)` → `htmlCanvasSessionStore.applyComposedDocument(...)`

---

## 5. Backend Streaming Protocol (SSE Events)

### 5.1 Agent 1 events (Content Strategist)

Event union:
- `inforgraphics_backend/src/modules/agents/contentStrategist/contentStrategist.events.ts`

Primary events:

- `run_started`: run metadata
- `assistant_delta`: streaming assistant text
- `tool_call_started` / `tool_call_completed` / `tool_call_error`
- `content.planned`: emitted after successful `finalize_content_plan`
- `handoff_complete`: includes `{ contentPlan, handoff, chatSummary }`
- `run_finished`
- `error`

### 5.2 Agent 2 events (Body Composer)

Event union:
- `inforgraphics_backend/src/modules/agents/bodyComposer/bodyComposer.events.ts`

Primary events:

- `run_started`
- `assistant_delta`
- `tool_call_*`
- `template.selected`
- `template.preview.completed`
- `body.assembly.completed`
- `body.validation.completed`
- `post_design.ready`
- `composition.document.ready` (**final html/css payload**)
- `run_finished`
- `error`

### 5.3 Frontend reducer + application

- Event reduction:
  - `inforgraphics_frontend/lib/agentsV2/reducePipelineEvent.ts`
- Application to canvas happens on:
  - `handoff_complete` (applies theme and sets preset/title)
  - `composition.document.ready` (applies composed HTML/CSS to iframe canvas)
  - `inforgraphics_frontend/stores/generationSessionStore.ts`

---

## 6. Agent Tools Catalog (Inputs/Outputs)

All tools return **JSON strings**.

### 6.1 Shared catalog tools (used by Agent 1 and Agent 2)

Source:
- `inforgraphics_backend/src/modules/agents/shared/tools/index.ts`

#### Tool: `get_canvas_context`

- **Input**: `{ preset?: "linkedin_1_1" | "linkedin_4_5" }`
- **Output**: canvas context (dimensions + band model)
- **Implementation**: `inforgraphics_backend/src/modules/agents/shared/tools/getCanvasContext.tool.ts`

#### Tool: `list_header_templates`

- **Input**: `{ group?, tags?, iconPosition?, limit? }`
- **Output**: `{ templates: TemplateMeta[], count, ... }`
- **Implementation**: `inforgraphics_backend/src/modules/agents/shared/tools/listHeaderTemplates.tool.ts`

#### Tool: `list_footer_templates`

- **Input**: `{ group?, tags?, closureIntent?, visualWeight?, limit? }`
- **Output**: `{ templates: TemplateMeta[], count, ... }`
- **Implementation**: `inforgraphics_backend/src/modules/agents/shared/tools/listFooterTemplates.tool.ts`

#### Tool: `list_card_templates`

- **Input**: `{ group?, tags?, infoFormat?, limit? }`
- **Output**: `{ templates: TemplateMeta[], count, ... }`
- **Implementation**: `inforgraphics_backend/src/modules/agents/shared/tools/listCardTemplates.tool.ts`

#### Tool: `list_html_diagram_templates`

- **Input**: `{ group?, tags?, diagramType?, diagramCategory?, limit? }`
- **Output**: `{ templates: TemplateMeta[], count, ... }`
- **Implementation**: `inforgraphics_backend/src/modules/agents/shared/tools/listHtmlDiagramTemplates.tool.ts`

#### Tool: `filter_svg_diagrams`

- **Input**: `{ diagramType?, category?, orientation?, minItemCount?, maxItemCount?, hasIcons?, limit? }`
- **Output**: `{ matches: SvgDiagramMeta[], count, ... }`
- **Implementation**: `inforgraphics_backend/src/modules/agents/shared/tools/filterSvgDiagrams.tool.ts`

---

### 6.2 Agent 1 tools (Content Strategist)

Tool list:
- `inforgraphics_backend/src/modules/agents/contentStrategist/tools/index.ts`

#### Tool: `route_brief`

- **Input**: `{}`
- **Output**: `{ route, autoSelected, nextSteps }`
- **Side effects**: stores selected design ids in run context (palette + font)
- **Implementation**: `contentStrategist/tools/routeBrief.tool.ts`

#### Tool: `list_color_presets`

- **Input**: `{ category?: string }`
- **Output**: `{ count, presets: ColorPreset[] }`
- **Implementation**: `contentStrategist/tools/listColorPresets.tool.ts`

#### Tool: `select_color_preset`

- **Input**: `{ colorPresetId: string }`
- **Output**: `{ ok, selected | error }`
- **Side effects**: writes selected id/name to run context
- **Implementation**: `contentStrategist/tools/selectColorPreset.tool.ts`

#### Tool: `list_font_combos`

- **Input**: `{ category?: string, featuredOnly?: boolean }`
- **Output**: `{ count, combos: FontCombo[] }`
- **Implementation**: `contentStrategist/tools/listFontCombos.tool.ts`

#### Tool: `select_font_combo`

- **Input**: `{ fontComboId: string }`
- **Output**: `{ ok, selected | error }`
- **Side effects**: writes selected id/label to run context
- **Implementation**: `contentStrategist/tools/selectFontCombo.tool.ts`

#### Tool: `suggest_icons`

- **Input**: `{ prefix: string, query: string, limit?: number }`
- **Output**: `{ ok, prefix, query, count, suggestions[] }`
- **Implementation**: `contentStrategist/tools/suggestIcons.tool.ts`

#### Tool: `pick_alternate_design`

- **Input**: `{ rotate?: "both" | "palette" | "fonts" }`
- **Output**: `{ ok, selected: { colorPresetId, colorPresetName, fontComboId, fontComboLabel } | error }`
- **Side effects**: mutates run context design seed and picks
- **Implementation**: `contentStrategist/tools/pickAlternateDesign.tool.ts`

#### Tool: `finalize_content_plan` (**terminal tool**)

- **Input**: permissive schema; normalized then validated to `ContentPlan` schemaVersion 2.
- **Output (success)**: `{ ok: true, contentPlan, handoff, sectionCount, bodySectionCount }`
- **Output (failure)**: `{ ok: false, errors[], attempt, maxAttempts, stopRetrying? }`
- **Implementation**: `contentStrategist/tools/finalizeContentPlan.tool.ts`

> Note: `finalize_strategist_handoff` also exists but is part of the legacy grid compiler pipeline; the HTML editor pipeline primarily uses `ContentPlan` → Agent 2.

---

### 6.3 Agent 2 tools (Body Composer)

Tool list:
- `inforgraphics_backend/src/modules/agents/bodyComposer/tools/index.ts`

#### Tool: `preview_header_html`

- **Input**: `{ templateId: string, slots?: Record<string, unknown> }`
- **Output**: `{ ok: true, templateId, html, css, slots, validation }`
- **Side effects**: stores `{ templateId, slots }` as `headerSelection` in run context
- **Implementation**: `bodyComposer/tools/templatePreviewTools.ts`

#### Tool: `preview_footer_html`

- **Input**: `{ templateId: string, slots?: Record<string, unknown> }`
- **Output**: `{ ok: true, templateId, html, css, slots, validation }`
- **Side effects**: stores `{ templateId, slots }` as `footerSelection` in run context
- **Implementation**: `bodyComposer/tools/templatePreviewTools.ts`

#### Tool: `preview_card_html`

- **Input**: `{ templateId: string, slots?: Record<string, unknown>, cellId?: string }`
- **Output**: `{ ok: true, templateId, html, css, slots, validation, cellId }`
- **Side effects**:
  - caches preview in `previewCache`
  - if `cellId` is provided, stores the HTML/slots in `cellPreviews[cellId]`
- **Implementation**: `bodyComposer/tools/templatePreviewTools.ts`

#### Tool: `preview_html_diagram_html`

- **Input**: `{ templateId: string, slots?: Record<string, unknown> }`
- **Output**: `{ ok: true, templateId, html, css, ... }`
- **Side effects**: caches in `previewCache["diagram:<templateId>"]`
- **Implementation**: `bodyComposer/tools/templatePreviewTools.ts`

#### Tool: `preview_svg_diagram_html`

- **Input**: `{ templateId: string, slots?: Record<string, unknown> }`
- **Output**: `{ ok: true, templateId, html, css, ... }`
- **Side effects**: caches in `previewCache["svg:<templateId>"]`
- **Implementation**: `bodyComposer/tools/templatePreviewTools.ts`

#### Tool: `bind_card_slots`

- **Input**: `{ templateId: string, slots: Record<string, unknown> }`
- **Output**: `{ ok: boolean, templateId, slots, validation: { valid, errors[] } }`
- **Purpose**: validate required slot keys against template manifest
- **Implementation**: `bodyComposer/tools/templatePreviewTools.ts`

#### Tool: `bind_diagram_slots`

- **Input**: `{ templateId: string, slots: Record<string, unknown> }`
- **Output**: `{ ok: true, templateId, slots }`
- **Implementation**: `bodyComposer/tools/templatePreviewTools.ts`

#### Tool: `select_header_template` / `select_footer_template` / `select_card_template`

- **Input**: `{ candidates: string[], cellId?: string }`
- **Output**: `{ ok: true, templateId }`
- **Purpose**: enforce “choose one of the candidate template ids”
- **Implementation**: `bodyComposer/tools/templatePreviewTools.ts`

#### Tool: `suggest_layout_css`

- **Input**: `{ rowIds?: string[], columnPattern?: "1col" | "2col" | "3col" }`
- **Output**: `{ ok: true, css: string }`
- **Purpose**: produce starter CSS snippets for body rows
- **Implementation**: `bodyComposer/tools/templatePreviewTools.ts`

#### Tool: `validate_body_html`

- **Input**: `{ html: string, css: string }`
- **Output**: `{ ok: boolean, errors: string[], warnings: string[] }`
- **Implementation**: `bodyComposer/tools/finalizeAndComposeTools.ts`

#### Tool: `assemble_post_design_from_previews`

- **Input**: `{}`
- **Output**:
  - success: `{ ok: true, postDesign, message }`
  - failure: `{ ok: false, error | errors[] }`
- **Purpose**: preferred one-shot finish using preview cache and selections
- **Implementation**: `bodyComposer/tools/finalizeAndComposeTools.ts`

#### Tool: `finalize_post_design` (**terminal tool**)

- **Input**: `PostDesignSpec` (strictly validated by Zod)
- **Output**:
  - success: `{ ok: true, postDesign, warnings?, message }`
  - failure: `{ ok: false, errors[], warnings?, attempt }`
- **Side effects**: stores `finalizedSpec` in run context
- **Implementation**: `bodyComposer/tools/finalizeAndComposeTools.ts`

#### Tool: `compose_post_document`

- **Input**: `{}`
- **Output**: `{ ok: true, html, css, templateIds }` or `{ ok: false, error }`
- **Side effects**: stores `composedDocument` in run context
- **Implementation**: `bodyComposer/tools/finalizeAndComposeTools.ts`

---

## 7. Template System

### 7.1 Template filesystem layout

The backend reads templates from:

- `inforgraphics_frontend/public/templates/**`

via:
- `inforgraphics_backend/src/modules/templates/paths.ts`

Registries:

- Cards: `public/templates/cards/crd-*`
- Headers: `public/templates/headers/hdr-*`
- Footers: `public/templates/footers/ftr-*`
- HTML diagrams: `public/templates/diagrams/diag-*`
- SVG diagrams: registry-backed assets and metadata

### 7.2 Preview vs Compose

- **Preview** tools render a single template fragment + CSS.
  - Cards include shared card CSS + template CSS.
- **Compose** merges header/body/footer into one artboard and merges all CSS.

Critical constraints:

- The composed document must include **card shared CSS + per-card CSS** for every card used in the body.
- Header/footer fragments should be extracted as semantic sections (`<header>` / `<footer>`) to avoid DOM nesting defects.

---

## 8. Frontend Application Model (HTML Canvas Editor)

### 8.1 `htmlCanvasSessionStore` as source of truth

`applyComposedDocument(...)` stores:

- `html`, `css` (templateCss)
- `preset`
- `headerTemplateId`, `footerTemplateId`
- `headerSlots`
- `bodyHtml`, `bodyCss`

File:
- `inforgraphics_frontend/stores/htmlCanvasSessionStore.ts`

### 8.2 Iframe `srcdoc` build (theme + fonts)

`buildIframeSrcdoc(html, css, preset, { designOverrideCss, fontLinkHref })` injects:

- base resets
- composed CSS
- `designOverrideCss` (palette tokens, font families)
- font stylesheet link (Google fonts)

File:
- `inforgraphics_frontend/lib/htmlCanvas/buildIframeSrcdoc.ts`

### 8.3 Design synchronization

`useHtmlDesignSync()` bridges design stores into iframe overrides:

- uses `buildDesignOverrideCss(tokens, headingFontFamily, bodyFontFamily)`
- writes `designOverrideCss` and `fontLinkHref` into `htmlCanvasSessionStore`

File:
- `inforgraphics_frontend/hooks/useHtmlDesignSync.ts`

---

## 9. Fallback Paths and Failure Modes

### 9.1 No LLM available

If `OPENAI_API_KEY` is missing (`hasLlm() === false`), Body Composer uses deterministic fallback:

- `assemblePostDesignFromContentPlan(contentPlan)`
- compose via `composePostDocument`

File:
- `inforgraphics_backend/src/modules/agents/bodyComposer/streamBodyComposer.ts`

### 9.2 Agent did not finalize

If Agent 2 does not call `finalize_post_design`, the backend attempts:

- `assemblePostDesignFromPreviewCache(runContext)` (uses cached previews + selections)
- validates body, then composes

### 9.3 Recursion limits / tool loops

Both agents use `recursionLimit` in LangChain streaming:

- Strategist: `env.CONTENT_STRATEGIST_RECURSION_LIMIT`
- Body composer: `env.BODY_COMPOSER_RECURSION_LIMIT`

When recursion is too low, tool loops may not complete (partial previews, incomplete slot binding), producing low-density output or fallback assembly.

---

## 10. Key Source Files (Quick Index)

### Backend

- Agent 1 entrypoint: `inforgraphics_backend/src/modules/agents/contentStrategist/agent.ts`
- Agent 1 streaming: `inforgraphics_backend/src/modules/agents/contentStrategist/streamContentStrategist.ts`
- Agent 1 tools: `inforgraphics_backend/src/modules/agents/contentStrategist/tools/*`
- Agent 2 entrypoint: `inforgraphics_backend/src/modules/agents/bodyComposer/agent.ts`
- Agent 2 streaming: `inforgraphics_backend/src/modules/agents/bodyComposer/streamBodyComposer.ts`
- Agent 2 tools: `inforgraphics_backend/src/modules/agents/bodyComposer/tools/*`
- Shared catalogs: `inforgraphics_backend/src/modules/agents/shared/tools/*`
- Composition: `inforgraphics_backend/src/modules/templates/composePostDocument.ts`
- Template loaders: `inforgraphics_backend/src/modules/templates/**`

### Frontend

- Run store: `inforgraphics_frontend/stores/generationSessionStore.ts`
- Canvas store: `inforgraphics_frontend/stores/htmlCanvasSessionStore.ts`
- Apply post design: `inforgraphics_frontend/lib/agentsV2/applyPostDesign.ts`
- Design sync: `inforgraphics_frontend/hooks/useHtmlDesignSync.ts`
- Iframe builder: `inforgraphics_frontend/lib/htmlCanvas/buildIframeSrcdoc.ts`

---

## 11. Recommended Review Questions (Architecture Checklist)

- **Contracts**: Are `ContentPlan` and `PostDesignSpec` stable and versioned sufficiently?
- **Completeness**: Do we validate that required slots are populated (not empty) before previewing or finalizing?
- **Density**: Do prompts enforce minimum content density relative to fixed canvas size?
- **Composition correctness**: Are header/footer extraction and CSS aggregation deterministic and test-covered?
- **Observability**: Are SSE events sufficient to debug partial tool runs and fallbacks?
- **Extensibility**: How do we introduce new template registries without changing agent prompts drastically?

