# Excalidraw Canvas Integration Architecture (NapLinc)

## Goal

Integrate **Excalidraw** as the “full functionality canvas” for the **Agentic LinkedIn Visual Pipeline** while:

- Keeping the **main dashboard frontend fast** (avoid shipping a large editor bundle everywhere).
- Aligning with `docs/AGENTIC_LINKEDIN_POST_GENERATION_PLAN.md` (versioned layout contract, streaming, immutable artifacts, editable canvas).
- Enabling an end-to-end workflow: **Agent Output → Canvas Editing → Export / Save Revisions**.

This document focuses on **where Excalidraw should live**, **how to isolate it**, and **how it should interface** with the agentic generation plan.

---

## Current Repo Context (Observed)

- **Frontend**: Next.js (`frontend/`, App Router), React 19, MUI.
- **Existing Feature Boundary**: `frontend/app/(dashboard)/content-creation/image-studio/page.tsx` already exists as a dedicated “Image Studio” route.
- **Agentic Plan Alignment**: The architecture plan recommends a canonical `LayoutDocumentV1` JSON contract and a frontend “canvas editor” that can edit without limits.

---

## Architectural Decision: How To Integrate Excalidraw Without A “Huge Frontend”

### Option A (Recommended): Embed Excalidraw In The Frontend As A Route-Scoped Editor (Lazy Loaded)

**Summary**

- Keep Excalidraw inside the existing Next.js frontend, but **only load it on the editor route** (for example `/(dashboard)/content-creation/image-studio`).
- Use **dynamic import** with `ssr: false` so the editor never renders on the server and stays client-only.
- Place all Excalidraw-specific code under a single feature module (so it does not contaminate the rest of the UI).

**Why This Works**

- Excalidraw is a large dependency. Route-scoped dynamic import ensures:
  - The main dashboard initial bundle stays small.
  - Only users who open the canvas pay the cost.
- It preserves a **single-app UX** (no iframe, no separate deployment).
- It matches your current direction: a dedicated “Image Studio” page already exists.

**Where It Lives**

- **UI Route**: `frontend/app/(dashboard)/content-creation/image-studio/`
- **Feature Module** (suggested):
  - `frontend/features/excalidraw/`
    - `components/ExcalidrawEditor.tsx` (dynamic wrapper)
    - `adapters/layoutDocumentV1ToScene.ts`
    - `adapters/sceneToLayoutDocumentV1.ts` (optional; see “Contracts” below)
    - `persistence/sceneStorage.ts` (save/load via API)
    - `types.ts`

**Handling Bundle Size**

- **Route-level Code Splitting**: dynamic import of the editor component.
- **Client-only Rendering**: avoid SSR for the editor.
- **Feature Isolation**: no Excalidraw imports from shared components used across the app.

**Operational Notes**

- This is the fastest path to production value while maintaining strong boundaries.
- It does not prevent you from moving to a separate app later if needed.

---

### Option B: “Editor As A Separate App” (Micro-Frontend Or Sub-Application)

**Summary**

- Run Excalidraw as a separate frontend (or separate Next.js app) deployed under a subdomain or path (for example `/studio`), then integrate via:
  - navigation with shared auth/session, or
  - an iframe (lowest integration effort, weakest UX).

**Pros**

- Hard isolation: the main dashboard never ships editor code.
- Independent deploy cadence for the editor.

**Cons**

- Increased architectural and operational complexity:
  - shared auth, routing, and cross-app state
  - artifact persistence and streaming event plumbing across boundaries
  - coordination costs for releases
- If iframe-based: compromises keyboard shortcuts, theming, and deep integration.

**When To Choose This**

- Only if bundle size becomes unacceptable even with route-level splitting, or you need independent scaling/release velocity for the editor.

---

## Recommendation

Adopt **Option A** now: **route-scoped Excalidraw inside `frontend/`** with strict feature isolation and dynamic import.

This aligns with the existing route `content-creation/image-studio` and satisfies your concern about a “huge frontend” by keeping the heavy editor out of shared bundles.

---

## Contract Alignment With The Agentic Plan

Your agentic plan’s most important decision is the **versioned layout contract** (`LayoutDocumentV1`). Excalidraw introduces a second model: the **Excalidraw Scene** (elements + appState + files).

You need to decide which is canonical.

### Recommended Canonical Source Of Truth (For NapLinc)

- **Server Canonical**: `LayoutDocumentV1`
- **Editor Working Format**: Excalidraw Scene (derived from `LayoutDocumentV1` when opening the editor)

This matches the plan’s goals:

- Agents emit `LayoutDocumentV1` deterministically and safely.
- The UI renders previews from the same model.
- Excalidraw is an *editing surface* that can be regenerated from the canonical model.

### How Excalidraw Fits The Plan

You already documented a feasible approach in `PROJECT_FINDINGS.md`:

- Render HTML/CSS or Layout in an offscreen DOM container.
- Measure bounding boxes.
- Convert the measured layout into native Excalidraw elements (rectangles + text + grouping).
- Discard HTML after conversion.

In agentic-plan terms, this can be implemented as:

- **Backend** emits `LayoutDocumentV1`
- **Frontend**:
  - renders the layout offscreen (or uses the same layout renderer used for preview)
  - converts it to Excalidraw Scene
  - mounts Excalidraw with that initial scene

---

## Persistence And Revisions (Production-Grade)

Align with the plan’s “Immutable Artifacts + Layout Revisions” principle.

### What To Store

- **Agent Output Artifact**: `layout_document_v1.json` (immutable)
- **User Revisions**:
  - `layout_revision` (if you support “round-trip” back to `LayoutDocumentV1`)
  - `excalidraw_scene_revision` (elements/appState/files) as the direct editor snapshot

### Practical Strategy (Incremental)

Start with:

- Store **Excalidraw Scene** revisions (because it is the true editable surface).
- Keep the original `LayoutDocumentV1` as the initial “agent snapshot”.

Then optionally add:

- `scene → LayoutDocumentV1` conversion if you need deterministic HTML/CSS export from the canonical contract, or if you want to re-run agents against user edits in a structured way.

---

## Streaming And UI Wiring (How “Start Agents” Should Feed The Canvas)

Following the agentic plan:

- Use SSE/WebSocket to stream **typed events**.
- When a `layout.document.final` event arrives:
  - Persist the artifact server-side.
  - In the Image Studio route, convert to Excalidraw scene and load into the editor.

Suggested editor lifecycle:

1. `Image Studio` loads with empty editor state.
2. User clicks **Start Agents**.
3. Stream:
   - context/post progress to the right panel
   - layout event when ready
4. On layout ready:
   - `LayoutDocumentV1 → Excalidraw Scene`
   - mount or update Excalidraw with the new scene
5. User edits.
6. User clicks Save/Export:
   - save scene snapshot as a revision
   - optionally serialize derived outputs (PNG/SVG) asynchronously

---

## Placement Guidance (Concrete)

### Frontend

- Keep Excalidraw integration inside the existing route:
  - `frontend/app/(dashboard)/content-creation/image-studio/`
- Add a dedicated feature module boundary:
  - `frontend/features/excalidraw/**`
- Only export small, stable “public” components:
  - `ExcalidrawCanvasHost`
  - `layoutToScene` converter
  - `saveScene` / `loadScene` client calls

### Backend (Suggested)

Create a dedicated module for generation and artifacts (as described in the agentic plan):

- `backend/src/modules/generation/**`
- `backend/src/modules/artifacts/**` (or combine if your backend is smaller today)

Store:

- generation runs
- step artifacts
- scene revisions

---

## Risks And Controls

- **Bundle Size Risk**: Mitigate via route-only dynamic import + strict feature isolation.
- **SSR/Browser APIs Risk**: Excalidraw must remain client-only. Never import it in server components.
- **Model Drift Risk**: Conversions between `LayoutDocumentV1` and Excalidraw scene can be lossy. Treat round-trip as optional and scope it carefully.
- **CSS Parity Risk**: Full CSS fidelity is not realistic. Prefer templates and measured layout conversion.

---

## Next Implementation Steps (Suggested)

- Add `@excalidraw/excalidraw` and integrate it only in the `image-studio` route using dynamic import.
- Define a minimal `LayoutDocumentV1 → Scene` converter that supports your first template(s): rectangles, text, grouping, and background.
- Add an API contract for:
  - `POST /generation-runs`
  - `GET /generation-runs/:id` (artifacts)
  - `POST /canvas-scenes/:runId/revisions` (save scene)
  - `GET /canvas-scenes/:runId/latest` (load scene)

This gives you a clean path to “full canvas functionality” with minimal impact on the rest of the frontend.

