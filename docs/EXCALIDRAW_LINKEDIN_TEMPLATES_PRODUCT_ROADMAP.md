# Excalidraw LinkedIn Templates Product Roadmap (Naplinc)

## Why this roadmap exists

Naplinc Studio already has a solid base:

- Canvas type entry (`StudioDashboard`) with LinkedIn-friendly dimensions.
- Preset frame enforcement in the editor (`App.tsx`) to keep content in bounds.
- Sidebar/panel shell for Templates, Elements, Text, Brandkit, Uploads, and Icons.
- A bridged studio experience with Naplinc auth/workspace context.

What is still missing for product-market fit:

- No template catalog lifecycle (authoring, publishing, versioning, analytics, retirement).
- No user template save/duplicate/edit model.
- Excalidraw defaults still feel "sketch-first" instead of "LinkedIn publishing-first."
- No style/theme abstraction for clean business layouts (beyond native rough style behavior).

This roadmap turns current editor integration into a LinkedIn template platform.

---

## Product North Star

Enable this flow:

1. User chooses a canvas type and objective.
2. User starts from a high-performing template (or their own saved template).
3. Template auto-applies a visual theme (Sketch, Clean, Bold, etc.) and brand defaults.
4. User edits quickly with purpose-built controls.
5. User exports or publishes with platform-safe dimensions and quality.

Success means users spend more time on message quality and less time arranging shapes manually.

---

## Core strategic bets

1. **Template System over blank canvas**
  - Default journey should be template-first, not tool-first.
2. **Theme Layer over style hacks**
  - "Sketch" becomes one theme, not the product identity.
3. **Guided structure over freeform chaos**
  - LinkedIn-specific composition blocks outperform arbitrary drawing.
4. **Data loop over static library**
  - Promote winning templates using usage and performance metrics.

---

## Template taxonomy (v1)

For each canvas family, target 20 curated templates initially.

### A) Image Post (Vertical / Square / Horizontal)

- Thought leadership quote
- Data point + insight
- Announcement
- Hiring post
- Case study teaser
- Checklist
- Myth vs reality
- Personal story highlight
- Before/after
- Event promo
- Offer/lead magnet
- Product update
- Founder note
- Team culture
- Customer testimonial
- Industry trend
- How-to mini guide
- Mistakes to avoid
- CTA-only conversion card
- Simple brand awareness visual

### B) Carousel (multi-slide storytelling)

- Hook + 5-step framework + CTA
- Problem/solution sequence
- Mistake/lesson sequence
- Case study walkthrough
- Opinion argument sequence
- Hiring sequence
- Portfolio/project showcase
- Product education sequence
- SOP/process explainer
- Data breakdown
- Comparison framework
- Personal journey
- FAQ sequence
- Objection handling
- Trend analysis
- Toolstack breakdown
- Industry predictions
- Story-driven CTA
- Lead magnet tease
- Webinar/event funnel

### C) Video cover and companion assets

- Podcast clip cover
- Webinar clip cover
- Product demo cover
- Founder message cover
- Hiring video cover
- Event teaser cover
- Testimonial clip cover
- Case study clip cover
- Educational snippet cover
- Announcement cover
- 10 additional niche variations by audience segment

### D) Profile and company branding canvases

- Profile banner variants
- Company cover variants
- Campaign overlays
- Hiring campaign headers
- Event campaign headers
- Lead-gen campaign headers
- Team branding headers
- Seasonal campaign headers

---

## Theme system vision (fixing "sketch style" mismatch)

Excalidraw style should be selectable as a design language, not mandatory.

## Theme families (v1 -> v2)

1. **Sketch** (existing Excalidraw-like behavior)
2. **Clean Corporate** (zero roughness, crisp stroke, controlled radius)
3. **Bold Social** (higher contrast, heavier typography, bright accents)
4. **Minimal Editorial** (clean spacing, neutral palette, subtle hierarchy)
5. **Brand-first** (workspace brand kit takes priority)

Each theme defines:

- shape defaults (roughness, stroke width/style, radius, shadows if supported via patterns)
- typography defaults (font families, scale, heading/body ratios)
- color tokens (background, primary, secondary, accent, text, muted)
- component tokens (cards, stat badges, CTA blocks, icon containers)

Important: "General rectangle and clean shapes" belong to theme presets + quick-insert components, not ad-hoc per-user manual tweaks.

---

## Platform architecture roadmap

## Phase 1: Foundation hardening (2-3 weeks)

### Goals

- Stabilize the existing studio shell for template-first UX.
- Prepare data contracts for templates and themes.

### Deliverables

- Canonical entities:
  - `CanvasType`
  - `Template`
  - `TemplateVersion`
  - `Theme`
  - `UserTemplate`
- Mapping contract from dashboard canvas type -> template catalog filters.
- Template panel implementation plan (replace placeholder behavior).

### Exit criteria

- Studio can load template metadata from API.
- Template panel shows searchable/filterable cards.
- Clear backend ownership for template persistence.

## Phase 2: Curated catalog v1 (3-4 weeks)

### Goals

- Launch first high-quality template library.

### Deliverables

- 20 templates per category (start with Image + Carousel first if sequencing needed).
- Template metadata schema:
  - category, objective, tone, difficulty, dimensions, tags
  - editable token fields (`hook`, `subtext`, `cta`, etc.)
  - recommended text limits
- QA rubric:
  - readability
  - text overflow resilience
  - visual hierarchy
  - export quality

### Exit criteria

- Users can instantiate templates into editable scenes.
- Template insertion is sub-2s in normal conditions.

## Phase 3: User template creation and save (2-3 weeks)

### Goals

- Let users create their own reusable assets.

### Deliverables

- "Save as template" from current canvas.
- User template manager:
  - private templates
  - duplicate, rename, archive, delete
  - workspace-level share (optional in v1.5)
- Version pinning (template changes do not break old projects).

### Exit criteria

- Users can create, re-open, and reuse their own templates reliably.

## Phase 4: Theme engine and non-sketch modes (3-5 weeks)

### Goals

- Deliver visual systems aligned with LinkedIn brand content.

### Deliverables

- Theme registry + theme selector in editor.
- One-click "restyle current template" behavior.
- Componentized blocks:
  - title block
  - stat block
  - CTA block
  - quote block
  - comparison block

### Exit criteria

- At least 4 production themes available.
- Users can switch themes without layout breakage in common templates.

## Phase 5: Intelligence and optimization loop (ongoing)

### Goals

- Improve template outcomes via evidence.

### Deliverables

- Analytics instrumentation:
  - template selected
  - template instantiated
  - edit depth
  - export completion
  - reuse rate
- Quality scoring and template promotion/retirement.
- AI-assisted draft generation from prompt + objective + tone + theme.

### Exit criteria

- Data-backed top templates identified per category.
- Monthly catalog refresh process in place.

---

## Proposed data model (product-facing)

## Template

- `id`, `name`, `category`, `canvasType`, `objective`, `tone`
- `thumbnailUrl`, `previewSceneId`
- `defaultThemeId`
- `fieldSchema` (token definitions + limits + validations)
- `status` (`draft`, `published`, `deprecated`)

## TemplateVersion

- `templateId`, `version`, `sceneSnapshot`, `createdBy`, `createdAt`
- `migrationNotes`

## UserTemplate

- `id`, `ownerUserId`, `workspaceId`, `sourceTemplateId?`
- `sceneSnapshot`, `themeId`, `isArchived`

## Theme

- `id`, `name`, `tokenSet`, `fontSet`, `shapeDefaults`
- `compatibleCanvasTypes`, `isSystemTheme`

---

## UX plan aligned to current code

Current code already has:

- dashboard canvas entry
- `/canvas` route with preset query handling
- pinned/hover panel system

Roadmap-aligned UX changes:

1. **Dashboard step-up**
  - Canvas type card click -> template chooser filtered by that type.
2. **Template panel activation**
  - Replace placeholder "Templates" panel with cards + filters + search.
3. **Create from template**
  - Applying a template injects scene + lock-safe frame + optional guides.
4. **Save as template**
  - Add topbar action or panel CTA.
5. **Theme picker**
  - Add style mode switcher (Sketch / Clean / Bold / Minimal / Brand).

---

## Content operations plan (how to produce 20/category)

1. Define design primitives and block library first.
2. Produce templates from blocks, not from scratch.
3. Run 2-stage review:
  - Design QA (visual quality)
  - Growth QA (LinkedIn objective fit)
4. Score templates before publish:
  - clarity
  - editability
  - density
  - conversion intent strength

This keeps quality consistent and prevents template debt.

---

## Risks and mitigations

- **Risk: Too many templates, poor quality**
  - Mitigation: strict publish rubric and staged rollout by category.
- **Risk: Theme switching breaks layout**
  - Mitigation: tokenized components and compatibility constraints by template.
- **Risk: User confusion from too many choices**
  - Mitigation: objective-first onboarding and recommended template set.
- **Risk: Excalidraw-native constraints**
  - Mitigation: embrace supported primitives, avoid trying full design-tool parity.

---

## 90-day execution slice (practical)

### Month 1

- finalize data model + API contract
- implement template listing/loading pipeline
- launch first 20 image templates

### Month 2

- launch first 20 carousel templates
- ship save-as-template and user template library
- add analytics instrumentation

### Month 3

- ship theme engine (Sketch + Clean + Bold + Minimal)
- add brand theme mapping
- start template optimization cycle from usage data

---

## KPI framework

- template select -> instantiate conversion
- instantiate -> export conversion
- median time to first export
- % exports from templates vs blank canvas
- user template reuse rate
- top 10 template contribution to total exports

These KPIs validate whether Studio becomes a growth feature, not just an editor.

---

## Immediate next steps (this week)

1. Approve category list and "20 per category" initial scope order.
2. Finalize theme definitions (at least Sketch vs Clean for v1).
3. Freeze `Template` and `Theme` schema in a lightweight tech spec.
4. Implement template panel backend contract and read path.
5. Build first 5 templates as "golden path" before batch-producing the full 20.

If this sequence is followed, Naplinc can evolve from an Excalidraw integration into a purpose-built LinkedIn visual publishing system.