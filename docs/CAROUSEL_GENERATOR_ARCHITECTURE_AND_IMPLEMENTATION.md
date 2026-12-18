# Carousel Generator — Architecture & Implementation Plan

## Document Purpose

This document defines the **target architecture**, **domain model**, and **phased implementation process** for the Naplinc LinkedIn Carousel Generator. It synthesizes:

- Product requirements from `carousel_generator_initial_idea.txt`
- Draft architecture notes from `carousel_generator_architecrure.txt`
- Existing Naplinc platform capabilities (workspaces, brand kits, assets, content planning, post generation)

**Audience:** Engineering leads, implementers, and future AI/agent integrations.

**Status:** Planning baseline — revise as phases complete.

---

## 1. Executive Summary

### What We Are Building

A **constraint-based, JSON-driven carousel editor** for LinkedIn. Users compose multi-slide carousels with:

- Themes (palettes, fonts, typography, background effects, slide counters)
- Branding (personal headshot/name/handle or business logo/website)
- Structured slide types (intro, middle, outro) with controlled layout — not freeform canvas editing
- Templates (JSON presets, marketplace-ready later)
- Server-side export (PNG/PDF via Playwright)
- Future AI generation (hooks, themes, full carousel drafts)

### Core Architectural Bet

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Rendering | **HTML + CSS (Tailwind)** | Pixel-consistent preview/export; AI generates JSON, not JSX |
| Editing model | **Controlled constraints** | Professional output, template reuse, fewer layout bugs |
| Backend | **Extend existing Express + Prisma** | Reuse auth, workspaces, brand kits, uploads |
| Frontend | **Dedicated Next.js app** (`carousel_maker_frontend`) | Heavy editor isolated from main MUI dashboard; integrate via route/iframe later |
| Scale posture | **Modular monolith + async workers** | Not microservices until export/AI volume demands it |
| Canonical data | **Versioned `CarouselDocument` JSON** | Single source of truth for editor, API, export, AI |

### What We Are NOT Building (v1)

- Unrestricted drag-and-drop design (Figma-like)
- Canvas-based editor (Excalidraw path is separate; carousel uses HTML rendering)
- Custom auth or separate user database
- Microservices from day one

---

## 2. Product Scope

### 2.1 LinkedIn Output Constraints

| Property | Value | Notes |
|----------|-------|-------|
| Slide aspect ratio | **4:5** (recommended) or **1:1** | LinkedIn carousel PDF/slides; pick one canonical size per workspace default |
| Design canvas | **1080 × 1350 px** (4:5) or **1080 × 1080 px** (1:1) | All layout math uses design pixels; UI scales with CSS `transform: scale()` |
| Export format | PNG per slide + optional PDF | Playwright screenshots at 2× for retina if needed |
| Max slides (soft) | 20 | Enforce in UI; validate server-side |

Lock **one default canvas size** in v1 (recommend **1080×1350**) to reduce layout branching.

### 2.2 Global Carousel Settings

| Area | Options |
|------|---------|
| **Color palette** | Predefined palettes + custom (background, text, accent) |
| **Fonts** | Primary + secondary (Google Fonts via Next.js font loader) |
| **Typography** | Title/paragraph sizes, alignment (left, center, right) |
| **Background effects** | Gradients, shapes, textures, patterns, arrows (layered) |
| **Slide counter** | Show/hide; style: filled / outline; corner radius |
| **Brand type** | `personal` \| `business` |
| **Personal branding** | Orientation top/bottom; avatar, name, handle |
| **Business branding** | Logo, website |

### 2.3 Slide Categories & Types

```
Carousel
├── Intro (first slide only, enforced)
│   ├── intro_standard     — tagline, title, paragraph, swipe indicator, optional bg image + opacity
│   ├── intro_headshot     — headshot block + standard content
│   └── intro_image        — prominent image slot + standard content
├── Middle (default for new slides)
│   ├── middle_text        — title, paragraph, counter show/hide
│   ├── middle_text_image  — text + image; orientation horizontal \| vertical; scale; border gaps
│   └── middle_image       — image only; scale; fit to borders
└── Outro (last slide only, enforced)
    └── outro_standard     — CTA-oriented variant of intro_standard
```

### 2.4 Editor Operations

- Add slide (middle default template)
- Duplicate, delete, reorder slides
- Per-slide type switch (within category constraints)
- Undo/redo (action-based, not full snapshots)
- Autosave (debounced, workspace-scoped)
- Export job (async)

### 2.5 Templates

Templates are **pure JSON** (`CarouselDocument` fragments + `TemplateManifest`), not React pages. Enables:

- Built-in starter templates
- User-saved templates (workspace)
- Future marketplace / AI template generation

---

## 3. Architectural Principles

1. **Build systems, not pages** — theme engine, layout engine, render registry, export pipeline are first-class modules.
2. **Separate business logic from rendering** — Zustand/actions mutate document; render engine is pure `(document, slideId) → React tree`.
3. **JSON is canonical** — React components are projections; DB stores JSON; export reads same JSON.
4. **Structured constraints over freedom** — sliders, presets, alignment enums; no arbitrary x/y dragging in v1.
5. **Design tokens, not raw colors in components** — `theme.palette.background` → CSS variables → Tailwind arbitrary values.
6. **Render only what is visible** — current ±1 slide in editor filmstrip for performance.
7. **Integrate with Naplinc, don’t fork identity** — workspaces, JWT/session, brand kits, upload assets.
8. **Standalone-first, integrate-second** — mirror proven Excalidraw integration pattern (`docs/EXCALIDRAW_SEPARATE_APP_TO_INTEGRATION_FLOW.md`).

---

## 4. System Context (Naplinc Platform)

### 4.1 Existing Assets to Reuse

| Naplinc capability | Carousel usage |
|--------------------|----------------|
| `Workspace` | Tenancy, permissions |
| `WorkspaceBrandKit` | Default fonts, colors, profile image/handle |
| `WorkspaceUploadAsset` | Images, logos, backgrounds (CDN URLs) |
| Express API + auth middleware | All carousel CRUD, export enqueue |
| Content planning / post generation (future) | Generate slide copy from plans |
| Main frontend route `/content-creation/carousel-maker` | Shell page → embed or deep-link to carousel app |

### 4.2 High-Level System Diagram

```mermaid
flowchart TB
  subgraph clients [Clients]
    MainUI[Naplinc Dashboard<br/>MUI Next.js]
    CarouselApp[Carousel Editor App<br/>Next.js + Tailwind]
  end

  subgraph api [Naplinc API]
    Express[Express API]
    CarouselMod[carousel module]
    ExportQ[Export queue]
  end

  subgraph workers [Workers]
    ExportWorker[export-worker<br/>Playwright]
  end

  subgraph data [Data Layer]
    PG[(PostgreSQL)]
    Redis[(Redis)]
    R2[(R2 / S3)]
  end

  MainUI -->|SSO / workspace context| CarouselApp
  CarouselApp -->|REST + WS| Express
  Express --> CarouselMod
  CarouselMod --> PG
  CarouselMod --> Redis
  CarouselMod --> R2
  ExportQ --> ExportWorker
  ExportWorker --> R2
  ExportWorker --> PG
```

### 4.3 Deployment Topology (Initial)

| Component | Host | Notes |
|-----------|------|-------|
| `carousel_maker_frontend` | Vercel (or subdomain `carousel.naplinc.com`) | Static + SSR routes |
| `backend` (carousel routes) | Existing Naplinc API | Same deploy unit as today |
| `export-worker` | Container / Railway / Fly | CPU-bound; scale independently later |
| PostgreSQL | Existing Neon/managed instance | New tables only |
| Redis | Existing Upstash | Autosave locks, export job state |
| Object storage | Existing R2/S3 | Exports + processed uploads |

---

## 5. Repository & Monorepo Strategy

### 5.1 Recommended Layout (Incremental)

Do **not** big-bang migrate the whole repo to Turborepo on day one. Phase it:

**Phase A (now):** Standalone `carousel_maker_frontend/` + new `backend/src/modules/carousel/`

**Phase B:** Extract shared package:

```
packages/
  carousel-types/          # Zod schemas + TS types (CarouselDocument v1)
  carousel-theme-engine/   # token → CSS variables (framework-agnostic)
  carousel-layout-engine/  # spacing rules per slide type
```

**Phase C (optional):** Turborepo root wrapping `apps/web`, `apps/carousel`, `apps/api`, `apps/export-worker`

### 5.2 Why Shared Types Matter

Frontend editor, Express validation, export worker, and future AI agents **must** import the same `CarouselDocument` Zod schema. Prevents:

- Invalid saves
- Export rendering wrong layout
- AI emitting unsupported slide types

---

## 6. Domain Model

### 6.1 Versioned Document Root

```typescript
/** Canonical persisted shape — version for migrations */
interface CarouselDocument {
  schemaVersion: 1;
  id: string;
  workspaceId: string;
  meta: {
    title: string;
    canvas: { width: 1080; height: 1350 };
    createdAt: string;
    updatedAt: string;
  };
  theme: ThemeConfig;
  branding: BrandingConfig;
  settings: CarouselSettings;
  slides: Slide[];
}

interface CarouselSettings {
  defaultCounterVisible: boolean;
  introEnforced: true;
  outroEnforced: true;
}
```

### 6.2 Theme Config

```typescript
interface ThemeConfig {
  paletteId?: string; // predefined palette key
  palette: {
    background: string;
    text: string;
    accent: string;
  };
  fonts: {
    primary: string;
    secondary: string;
  };
  typography: {
    titleSize: number;      // px at design resolution
    paragraphSize: number;
    alignment: 'left' | 'center' | 'right';
  };
  effects: BackgroundEffectsConfig;
  counter: {
    visible: boolean;
    style: 'filled' | 'outline';
    radius: number;
  };
  borderRadius: number; // slide container radius
}
```

### 6.3 Branding Config

```typescript
interface BrandingConfig {
  type: 'personal' | 'business';
  personal?: {
    orientation: 'top' | 'bottom';
    avatarAssetId?: string;
    avatarUrl?: string;
    name: string;
    handle: string;
  };
  business?: {
    logoAssetId?: string;
    logoUrl?: string;
    website: string;
  };
}
```

### 6.4 Slide Model

```typescript
interface Slide {
  id: string;
  category: 'intro' | 'middle' | 'outro';
  type: SlideTypeKey; // registry key
  content: SlideContent; // discriminated union by type
  layout: LayoutOverrides; // controlled knobs only
  style: SlideStyleOverrides; // per-slide optional overrides
}

type SlideTypeKey =
  | 'intro_standard'
  | 'intro_headshot'
  | 'intro_image'
  | 'middle_text'
  | 'middle_text_image'
  | 'middle_image'
  | 'outro_standard';
```

**Content examples (discriminated union):**

```typescript
// middle_text_image
interface MiddleTextImageContent {
  title: string;
  paragraph: string;
  showCounter: boolean;
  image?: { assetId: string; url: string };
  imageLayout: {
    orientation: 'horizontal' | 'vertical';
    scale: number; // 0.5 - 1.0
    gap: number;   // px padding inside slide frame
  };
}
```

### 6.5 Layout Overrides (Controlled Only)

```typescript
interface LayoutOverrides {
  contentPadding?: number;
  verticalAlign?: 'top' | 'center' | 'bottom';
  textWidth?: 'narrow' | 'default' | 'wide';
  // NO arbitrary x/y in v1
}
```

### 6.6 Template Manifest

```typescript
interface CarouselTemplate {
  id: string;
  name: string;
  category: 'minimal' | 'bold' | 'professional' | 'creator';
  previewImageUrl: string;
  document: Partial<CarouselDocument>; // theme + slide skeletons
  constraints?: {
    allowedSlideTypes?: SlideTypeKey[];
    maxSlides?: number;
  };
}
```

---

## 7. Engine Architecture

Engines live in `carousel_maker_frontend` initially; extract to `packages/` when stable.

### 7.1 Render Engine

**Responsibility:** `CarouselDocument + slideId → React component tree`

```
Slide JSON
    → slideRegistry[type]
    → Composed layers (Background → Effects → Branding → Content → Counter)
    → HTML + Tailwind + CSS variables
```

**Slide registry (required pattern):**

```typescript
const slideRegistry: Record<SlideTypeKey, React.ComponentType<SlideRenderProps>> = {
  intro_standard: IntroStandardSlide,
  intro_headshot: IntroHeadshotSlide,
  intro_image: IntroImageSlide,
  middle_text: MiddleTextSlide,
  middle_text_image: MiddleTextImageSlide,
  middle_image: MiddleImageSlide,
  outro_standard: OutroStandardSlide,
};
```

**Layer stack (every slide):**

```
<SlideFrame>
  <BackgroundLayer effects={theme.effects} />
  <BrandingLayer branding={branding} />
  <ContentLayer slide={slide} />
  <CounterLayer index={n} total={total} theme={theme.counter} />
</SlideFrame>
```

### 7.2 Theme Engine

**Responsibility:** `ThemeConfig → CSS custom properties + font faces`

```typescript
function themeToCssVars(theme: ThemeConfig): React.CSSProperties {
  return {
    '--cg-bg': theme.palette.background,
    '--cg-text': theme.palette.text,
    '--cg-accent': theme.palette.accent,
    '--cg-font-primary': theme.fonts.primary,
    '--cg-title-size': `${theme.typography.titleSize}px`,
    // ...
  };
}
```

Components consume: `className="text-[var(--cg-text)] bg-[var(--cg-bg)]"`.

Predefined palettes ship as JSON; custom palette writes directly to `theme.palette`.

### 7.3 Layout Engine

**Responsibility:** Compute content region insets from slide type + branding + image orientation.

```typescript
function resolveContentBox(
  slide: Slide,
  branding: BrandingConfig,
  canvas: { width: number; height: number }
): ContentBox {
  // e.g. intro_headshot → offset top by HEADSHOT_BLOCK_HEIGHT
  // middle_text_image vertical → image column width = f(scale, gap)
}
```

**Rules (examples):**

| Condition | Layout behavior |
|-----------|-----------------|
| `intro_headshot` | Reserve top/bottom band for avatar block based on `branding.personal.orientation` |
| `middle_text_image` + `vertical` | Image column full height minus gaps; text in remaining column |
| `middle_text_image` + `horizontal` | Image band full width; text below |
| `middle_image` | Image box inset by `gap`; `object-fit: cover` |

All math in **design pixels** (1080×1350); preview scales uniformly.

### 7.4 Template Engine

- Apply template: merge `Partial<CarouselDocument>` onto current doc (deep merge with rules)
- Validate against `constraints`
- Clone system templates to user templates (workspace scope)

### 7.5 Export Engine (Server)

**Never export in browser for production quality.**

```
POST /api/workspaces/:id/carousels/:id/export
  → validate document
  → enqueue job (Redis/BullMQ)
  → export-worker:
       render route /export-render?token=...
       Playwright screenshot per slide @ 1080×1350
       zip PNGs / assemble PDF
       upload to R2
  → webhook or poll job status
  → client download URL
```

Export render route uses **same React slide components** (shared package or prebuilt bundle) to guarantee WYSIWYG.

### 7.6 Animation Engine (v2+)

Framer Motion for editor transitions only in v1; exported slides are static images.

---

## 8. Editor UX Architecture

### 8.1 Layout

```
┌──────────────┬─────────────────────────────┬──────────────────┐
│ Left Sidebar │         Canvas              │ Right Inspector  │
│              │   (scaled slide preview)    │                  │
│ Templates    │                             │ Contextual props │
│ Slides list  │   [ ◀ prev │ current │ next ▶ ]                │
│ Theme        │                             │                  │
│ Branding     │                             │                  │
│ Assets       │                             │                  │
│ AI (later)   │                             │                  │
└──────────────┴─────────────────────────────┴──────────────────┘
```

### 8.2 Left Sidebar Sections

| Section | Actions |
|---------|---------|
| **Templates** | Browse, apply, save as template |
| **Slides** | Thumbnails, add, duplicate, delete, reorder (drag handle on list only) |
| **Theme** | Palette, fonts, typography, effects, counter |
| **Branding** | Personal/business mode, fields, pull from brand kit |
| **Assets** | Upload, pick from workspace library |

### 8.3 Right Inspector (Contextual)

Driven by **selection target**: slide | title | paragraph | image | branding | counter.

| Selection | Controls |
|-----------|----------|
| Title | Size preset, weight, color token, alignment |
| Paragraph | Size, spacing |
| Image | Scale slider, opacity (intro bg), fit, gap, orientation |
| Slide | Type picker (filtered by category), show counter |
| Theme global | Palette, fonts, effects |

### 8.4 Preview Performance

- Render **3 slides max** in DOM: `activeIndex - 1`, `activeIndex`, `activeIndex + 1`
- Thumbnails: static low-res preview images (generate on save) or scaled down registry render at 0.15 scale
- Debounce theme changes: 16ms rAF batching for CSS var updates

### 8.5 State Management (Zustand)

| Store | Responsibility |
|-------|----------------|
| `editorStore` | UI: active slide, selection, panel mode |
| `documentStore` | `CarouselDocument` source of truth |
| `historyStore` | Undo/redo action stack |
| `assetStore` | Upload progress, picker cache |
| `exportStore` | Job id, status, download URL |

**History pattern (action-based):**

```typescript
{ type: 'SLIDE_UPDATE_CONTENT', slideId, path: 'title', value: '...' }
```

Invert actions for undo. Cap stack at 100 entries.

---

## 9. Backend Design

### 9.1 Module Location

```
backend/src/modules/carousel/
  carousel.routes.ts
  carousel.controller.ts
  carousel.service.ts
  carousel.validation.ts      # Zod from shared types
  carousel.export.service.ts
  carousel.templates.service.ts
```

Register routes under `/api/workspaces/:workspaceId/carousels`.

### 9.2 API Surface (v1)

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/carousels` | Create empty carousel (intro + outro defaults) |
| `GET` | `/carousels` | List workspace carousels |
| `GET` | `/carousels/:id` | Get full document |
| `PATCH` | `/carousels/:id` | Partial update (autosave) |
| `PUT` | `/carousels/:id/document` | Full document replace (validated) |
| `POST` | `/carousels/:id/duplicate` | Clone |
| `DELETE` | `/carousels/:id` | Soft delete |
| `POST` | `/carousels/:id/slides` | Insert slide at index |
| `PATCH` | `/carousels/:id/slides/reorder` | `{ orderedSlideIds: string[] }` |
| `GET` | `/carousel-templates` | System + workspace templates |
| `POST` | `/carousels/:id/export` | Enqueue export |
| `GET` | `/exports/:jobId` | Poll export status |

**Auth:** Existing workspace membership middleware on every route.

**Autosave:** `PATCH` with `If-Unmodified-Since` or `revision` integer for optimistic concurrency.

### 9.3 Database Schema (Prisma)

New models (names tentative):

```prisma
model CarouselProject {
  id             String   @id @default(uuid())
  workspaceId    String
  createdById    String
  lastEditedById String
  title          String
  document       Json     // CarouselDocument v1
  documentVersion Int     @default(1)
  preview        Json?    // thumbnail URLs per slide
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  workspace Workspace @relation(...)
  exports   CarouselExportJob[]
}

model CarouselTemplate {
  id          String @id @default(uuid())
  workspaceId String?  // null = system template
  name        String
  category    String
  manifest    Json     // CarouselTemplate
  previewUrl  String?
  visibility  String   // PRIVATE | WORKSPACE | PUBLIC (future)
}

model CarouselExportJob {
  id          String   @id @default(uuid())
  carouselId  String
  workspaceId String
  status      String   // PENDING | PROCESSING | COMPLETED | FAILED
  format      String   // PNG_ZIP | PDF
  artifactUrl String?
  error       String?
  createdAt   DateTime @default(now())
}
```

**Reuse (no duplication):**

- `WorkspaceBrandKit` → "Apply brand kit" action maps to `theme` + `branding`
- `WorkspaceUploadAsset` → image references by `assetId` + cached `url`

### 9.4 Redis Usage

| Key pattern | Purpose |
|-------------|---------|
| `carousel:autosave:{id}` | Debounce coalescing |
| `carousel:export:{jobId}` | Progress % |
| `carousel:lock:{id}` | Short edit lock for collaborative v2 |

### 9.5 Asset Pipeline

Upload flow reuses existing workspace upload endpoint:

1. Client uploads → R2
2. Server records `WorkspaceUploadAsset` with dimensions
3. Carousel document stores `assetId` reference only
4. Export worker resolves fresh signed URLs

Image processing (v1.1): server-side Sharp → WebP + thumbnail.

---

## 10. Frontend Application Structure

Root: `carousel_maker_frontend/`

```
app/
  (editor)/
    carousels/[id]/page.tsx       # main editor
    export-render/page.tsx        # headless export view (auth token)
  layout.tsx
modules/
  editor/                         # shell, sidebars, inspector
  slides/                         # slide list UI
  themes/                         # theme panel
  branding/
  templates/
  assets/
  export/
engine/
  renderer/                       # SlideRenderer, registry, layers
  theme/
  layout/
  templates/
components/
  ui/                             # shadcn
store/
  documentStore.ts
  editorStore.ts
  historyStore.ts
lib/
  api-client.ts                   # calls Naplinc Express API
  auth.ts                         # token from parent or cookie
types/
  carousel.document.ts            # until extracted to package
```

### 10.1 Auth Integration Options

| Approach | Pros | Cons |
|----------|------|------|
| **A. Shared cookie domain** | Seamless SSO | Requires domain alignment |
| **B. Token handoff from main app** | Works cross-domain | Short-lived JWT in query → sessionStorage |
| **C. iframe embed** | Isolated deploy | Harder UX, height/layout |

**Recommendation:** Start with **B** for standalone dev; move to **A** before production.

### 10.2 Main App Integration

`frontend/app/(dashboard)/content-creation/carousel-maker/page.tsx`:

- v1: Button "Open editor" → new tab to carousel app with workspace token
- v2: Full iframe or shared layout with consistent header

---

## 11. AI Integration (Future Phases)

Not in MVP, but architecture must support:

| Feature | Input | Output |
|---------|-------|--------|
| Hook generator | Topic, audience | Title, tagline, CTA strings |
| Theme generator | Mood, brand kit | `ThemeConfig` |
| Carousel generator | Brief, plan id | Full `CarouselDocument` skeleton |

**Integration point:** Naplinc `contentPlanning` / `postGeneration` agents emit `CarouselDocument` partials validated by same Zod schema.

---

## 12. Security & Multi-Tenancy

- Every carousel row scoped by `workspaceId`; enforce on all queries
- Export render tokens: single-use, short TTL, scoped to one carousel revision
- Validate uploaded asset IDs belong to same workspace before persisting
- Rate limit export enqueue per workspace (e.g. 10/hour free tier)
- Sanitize text content (XSS) — slides are React text nodes, not `dangerouslySetInnerHTML`

---

## 13. Observability & Quality

| Metric | Target (v1) |
|--------|-------------|
| Editor TTI | < 3s on broadband |
| Autosave latency | < 500ms p95 |
| Export time (10 slides) | < 60s p95 |
| Preview FPS during typing | 60fps CSS-only updates |
| Schema validation errors | 0 in production (Zod on API) |

**Testing pyramid:**

- Unit: layout engine, theme token resolver, reducers
- Component: each slide type × 2 themes snapshot (Vitest + happy-dom)
- Integration: API CRUD + document roundtrip
- E2E: create → edit → export download (Playwright)
- Visual regression: 10 golden templates @ export resolution

---

## 14. Implementation Phases

### Phase 0 — Contract & Scaffold (1 week)

**Goals:** Frozen v1 document schema; runnable skeleton.

| Task | Owner | Done when |
|------|-------|-----------|
| Define `CarouselDocument` Zod schema + TS types | BE/FE | Schema reviewed |
| Prisma models + migration | BE | Tables live |
| Carousel module routes stub | BE | CRUD returns mock/empty doc |
| Editor route shell (3-column layout) | FE | Navigable UI |
| `SlideRenderer` + one slide (`middle_text`) | FE | Renders from JSON |

**Exit criteria:** Save/load roundtrip works end-to-end with one slide type.

---

### Phase 1 — Theme & Branding Foundation (1–2 weeks)

| Task | Done when |
|------|-----------|
| Theme engine → CSS variables | Changing palette updates preview live |
| 8–12 predefined palettes | Palette picker works |
| Custom color picker | Writes to `theme.palette` |
| Font pair selector (Google Fonts) | Fonts load via `next/font` |
| Branding layer (personal + business) | Branding visible on all slides |
| Import from `WorkspaceBrandKit` | One-click apply |

**Exit criteria:** User can brand a single `middle_text` slide consistently.

---

### Phase 2 — Full Slide Registry (2–3 weeks)

Implement all slide types from Section 2.3 with layout engine rules.

| Slide type | Priority |
|------------|----------|
| `middle_text` | P0 (done in Phase 0) |
| `intro_standard` | P0 |
| `outro_standard` | P0 |
| `middle_text_image` | P0 |
| `middle_image` | P1 |
| `intro_headshot` | P1 |
| `intro_image` | P1 |

**Exit criteria:** User can build a complete 5-slide carousel with intro, middles, outro.

---

### Phase 3 — Editor UX & Document Operations (2 weeks)

| Task | Done when |
|------|-----------|
| Slide list: add, duplicate, delete, reorder | Order persisted |
| Intro/outro enforcement | Cannot delete first/last |
| Undo/redo | 20+ action types covered |
| Autosave debounce + revision conflict | No silent overwrites |
| Right inspector for all content fields | Parity with product spec |
| Background effects v1 (gradient + shapes) | 3 effect presets |

**Exit criteria:** Internal team can produce a carousel without developer help.

---

### Phase 4 — Assets & Templates (1–2 weeks)

| Task | Done when |
|------|-----------|
| Asset picker → `WorkspaceUploadAsset` | Images in slides |
| Background image + opacity on intro | Works per spec |
| 6 system templates (JSON) | Apply template resets structure |
| Save as user template | Workspace scoped |

**Exit criteria:** New user starts from template, swaps copy/images, exports.

---

### Phase 5 — Export Pipeline (2 weeks)

| Task | Done when |
|------|-----------|
| `/export-render` route with auth token | Headless render works |
| Export worker (Playwright) | PNG zip downloadable |
| Job status polling UI | User sees progress |
| PDF export (optional) | Multi-slide PDF |

**Exit criteria:** Exported PNG matches editor preview (visual regression pass).

---

### Phase 6 — Naplinc Integration (1 week)

| Task | Done when |
|------|-----------|
| Dashboard page links to editor with workspace context | E2E from main app |
| List carousels in workspace | User sees saved projects |
| Permissions aligned with workspace roles | Non-members blocked |

**Exit criteria:** Beta user flow from Naplinc login → carousel → export.

---

### Phase 7 — Polish & Scale Hardening (ongoing)

- Counter styles (filled/outline/radius)
- Textures, patterns, arrows (effects library)
- Emoji picker section (intro)
- Thumbnail generation on save
- Performance: virtualized slide list for 20 slides
- Extract `packages/carousel-types`
- Load testing export worker

---

### Phase 8 — AI Features (post-MVP)

- Hook / theme / full carousel generation
- Content plan → carousel draft
- Quality scoring integration (LinkedIn guidelines doc)

---

## 15. Critical Decisions Log

| # | Decision | Alternatives considered | Resolution |
|---|----------|-------------------------|------------|
| 1 | HTML rendering vs Canvas | Excalidraw, Fabric.js | **HTML** — better templates + AI + Tailwind |
| 2 | Separate app vs inside main frontend | Single Next.js | **Separate app** first — isolate bundle size |
| 3 | Extend Express vs Next.js API routes | Fullstack monolith | **Express** — matches Naplinc |
| 4 | Controlled layout vs free drag | Figma-like | **Controlled** — product positioning |
| 5 | Canvas size | 1080×1080 vs 1080×1350 | **1080×1350** default (4:5) |
| 6 | State | Redux, Jotai | **Zustand** |
| 7 | Export | html2canvas client | **Playwright server** |

---

## 16. Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Preview ≠ export mismatch | High | Shared React components in export bundle |
| Font loading in Playwright | Medium | Embed fonts in export-render; wait for `document.fonts.ready` |
| Large images slow export | Medium | Pre-process uploads; max dimension server-side |
| Schema drift FE/BE | High | Single Zod package, CI contract test |
| Scope creep (freeform editor) | High | Product principle: structured constraints |
| Two frontends styling divergence | Low | Carousel app self-contained; dashboard only links |

---

## 17. Success Criteria (MVP)

- [ ] User creates carousel from template in < 2 minutes
- [ ] All v1 slide types implemented and editable
- [ ] Theme + branding apply globally
- [ ] Autosave reliable with conflict handling
- [ ] Export PNG zip matches preview (automated visual test)
- [ ] Workspace isolation verified
- [ ] Integrated entry from Naplinc dashboard

---

## 18. Appendix A — Predefined Palette Keys (Starter Set)

Ship as `packages/carousel-types/palettes.json`:

- `naplinc-blue`, `midnight`, `sunset`, `forest`, `mono`, `coral`, `slate`, `lavender`

Each entry: `{ background, text, accent }`.

---

## 19. Appendix B — Slide Type → Component Map

| Registry key | Component | Category |
|--------------|-----------|----------|
| `intro_standard` | `IntroStandardSlide` | intro |
| `intro_headshot` | `IntroHeadshotSlide` | intro |
| `intro_image` | `IntroImageSlide` | intro |
| `middle_text` | `MiddleTextSlide` | middle |
| `middle_text_image` | `MiddleTextImageSlide` | middle |
| `middle_image` | `MiddleImageSlide` | middle |
| `outro_standard` | `OutroStandardSlide` | outro |

---

## 20. Appendix C — Related Documents

| Document | Relevance |
|----------|-----------|
| `carousel_generator_initial_idea.txt` | Product requirements source |
| `carousel_generator_architecrure.txt` | Draft architecture notes |
| `docs/EXCALIDRAW_SEPARATE_APP_TO_INTEGRATION_FLOW.md` | Integration pattern reference |
| `docs/LINKEDIN_POST_QUALITY_SCORING_GUIDELINES.md` | Future quality scoring for carousel copy |

---

## 21. Next Immediate Actions

1. **Review and approve** `CarouselDocument` schema (Section 6) — adjust fields before coding.
2. **Create Prisma models** (`CarouselProject`, `CarouselTemplate`, `CarouselExportJob`).
3. **Implement Phase 0** in `carousel_maker_frontend` + `backend/src/modules/carousel/`.
4. **Replace placeholder** `carousel-maker/page.tsx` with link to standalone editor (Phase 6 can be earlier if needed for demos).

---

*Last updated: 2026-05-16*
