# Excalidraw Separate-App to Integration Flow (Detailed Plan)

## Recommendation Check

Your approach is correct and low-risk:

1. Build and validate Excalidraw capability in isolation.
2. Implement and harden the HTML/CSS -> Excalidraw preprocessor there.
3. Integrate into the main product only after quality gates pass.

This minimizes blast radius, avoids blocking core app development, and lets you iterate quickly on conversion quality.

## North Star

Enable this workflow in production:

1. Agent outputs structured layout input.
2. Input is converted into native Excalidraw scene elements.
3. User edits freely in Excalidraw.
4. Revisions are saved and exported.
5. Experience is embedded inside NapLinc with acceptable performance.

## Guiding Principles

- Keep canonical data model explicit (recommended: `LayoutDocumentV1` as server canonical).
- Treat Excalidraw as the editing surface, not the source of initial semantic intent.
- Avoid full CSS engine reimplementation ("rebuilding a browser").
- Prefer measurable gates over subjective "looks good".
- Integrate only when conversion quality and editor UX are stable.

## Phase 0: Scope Lock and Contracts (1-2 days)

## Goals

- Define what inputs are supported in v1.
- Freeze minimum conversion contract.
- Define objective success metrics.

## Actions

- Define allowed input subset for v1:
  - tags: `div`, `p`, `h1-h4`, optional `img`
  - styles: typography, colors, spacing, border, radius, alignment
  - explicitly out of scope: complex grid/flex edge cases, pseudo-elements, advanced filters
- Define output contract:
  - Excalidraw scene elements (`rectangle`, `text`, groups)
  - optional metadata in `customData` for traceability
- Define acceptance metrics:
  - geometry deviation threshold (for example <= 4px for key blocks)
  - text overflow rate
  - conversion success percentage on template suite
  - rendering latency budget

## Exit Criteria

- Written contract doc approved.
- Test fixtures list approved (at least 10-20 representative templates).

## Phase 1: Standalone Excalidraw Sandbox App (3-5 days)

## Goals

- Create isolated environment for rapid editor and converter iteration.
- Keep no dependency on NapLinc business logic.

## Actions

- Create standalone app (recommended: small Next.js or Vite React app).
- Install and mount `@excalidraw/excalidraw`.
- Add capability toggles:
  - load scene JSON
  - import preprocessor output
  - save scene snapshot
  - export PNG/SVG
- Add a debug panel:
  - input HTML/CSS pane
  - conversion logs
  - bounding box overlays

## Exit Criteria

- Excalidraw editor fully operational standalone.
- Scene import/export cycle works reliably.
- Basic sample scene can be edited and re-saved without corruption.

## Phase 2: Preprocessor v1 (DOM-Measure Then Convert) (1-2 weeks)

## Goals

- Implement practical converter without CSS reimplementation.
- Produce editable native Excalidraw elements.

## Preferred Strategy

Use hidden/offscreen DOM rendering:

1. Render source HTML/CSS into isolated container.
2. Let browser compute layout.
3. Walk selected DOM nodes.
4. Read `getBoundingClientRect()` + computed styles.
5. Map nodes to Excalidraw primitives.

## Mapping Rules (v1)

- `div` -> `rectangle`
  - `background-color` -> fill
  - border -> stroke + width
  - radius -> closest Excalidraw roundness
- text nodes / `p` / headings -> `text`
  - font size/weight/color/alignment -> nearest supported values
- hierarchy -> grouping
  - preserve parent-child grouping for move/resize ergonomics

## Technical Components

- `layoutEngine.ts`: offscreen render and node measurement
- `styleNormalizer.ts`: normalize computed CSS into converter-friendly values
- `nodeMapper.ts`: map normalized nodes to Excalidraw element drafts
- `sceneAssembler.ts`: generate final scene JSON
- `validator.ts`: sanity checks (non-negative dimensions, text presence, IDs)

## Exit Criteria

- 80%+ fixtures convert with acceptable layout.
- Conversion failures produce actionable diagnostics, not silent output.

## Phase 3: Quality Harness and Reliability (1 week)

## Goals

- Make behavior measurable and regressions visible.

## Actions

- Build fixture-based test suite:
  - input HTML/CSS + expected geometry snapshots
- Add visual diff checks:
  - source render vs converted scene screenshot
- Add performance benchmarks:
  - conversion time per template
  - memory profile for large layouts
- Add edge-case tests:
  - long text, missing fonts, image load failure, unsupported styles

## Exit Criteria

- Stable pass rate target reached (for example 90% on agreed suite).
- P95 conversion time meets budget.
- Known limitations documented with examples and mitigations.

## Phase 4: Packaging Boundary for Integration (3-4 days)

## Goals

- Make converter/editor integration consumable by NapLinc with minimal coupling.

## Actions

- Extract reusable package/module API:
  - `convertHtmlToScene(input): ConversionResult`
  - `validateScene(scene): ValidationResult`
  - optional `sceneDiagnostics`
- Define versioned interfaces.
- Add changelog and migration notes.

## Exit Criteria

- Clean API surface with no app-specific dependencies.
- Semver-style release process for converter module.

## Phase 5: Integrate into NapLinc (Route-Scoped, Lazy Loaded) (1 week)

## Goals

- Embed validated editor flow in product without increasing global bundle risk.

## Actions

- Integrate only under dedicated route:
  - `frontend/app/(dashboard)/content-creation/image-studio/`
- Use dynamic import + client-only mount (`ssr: false` pattern).
- Wire pipeline:
  - Agent output (`LayoutDocumentV1`) -> preprocessor -> scene -> Excalidraw
- Persist:
  - immutable original artifact
  - mutable scene revisions
- Add user controls:
  - regenerate
  - save revision
  - export

## Exit Criteria

- Main app baseline performance unaffected outside studio route.
- End-to-end user flow works in staging with persistence.

## Phase 6: Staging Validation and Rollout (1 week)

## Goals

- Validate production-like behavior and release safely.

## Actions

- Run staging UAT with real content.
- Track metrics:
  - conversion success rate
  - manual correction frequency
  - session errors
  - latency
- Progressive rollout:
  - internal users
  - selected beta tenants
  - general availability

## Exit Criteria

- SLOs met for reliability and latency.
- No critical blockers from beta feedback.

## Suggested Timeline (Indicative)

- Phase 0: 1-2 days
- Phase 1: 3-5 days
- Phase 2: 1-2 weeks
- Phase 3: 1 week
- Phase 4: 3-4 days
- Phase 5: 1 week
- Phase 6: 1 week

Total: about 5-8 weeks depending on template complexity and quality bar.

## Roles and Ownership

- Product/Design: fixture definitions, visual acceptance standards.
- Frontend: Excalidraw integration, converter implementation, UX.
- Platform/Backend: artifact persistence, revision API, telemetry.
- QA: fixture regression suite and visual diff approvals.

## Key Risks and Mitigations

- CSS parity gaps:
  - mitigate by strict supported subset and explicit unsupported list
- Font/text mismatch:
  - use controlled font set and fallback strategy, add text overflow detection
- Performance drift:
  - enforce fixture benchmark budgets in CI
- Coupling during integration:
  - keep converter package boundary strict and versioned

## Definition of Done (Program-Level)

- A user can generate a layout, open it in Excalidraw, edit without restrictions, save revisions, and export.
- Conversion quality is within agreed thresholds for target templates.
- Integration does not degrade non-studio app performance.
- Documented limitations and runbook exist for support/operations.

## First Concrete Next Steps (This Week)

1. Finalize supported HTML/CSS subset and fixture list.
2. Create standalone Excalidraw sandbox app with import/export and debug panel.
3. Implement minimal converter for `div + heading + paragraph + basic styles`.
4. Add first 10 fixtures and geometry assertions.
5. Review results and lock v1 quality thresholds before full integration work.

