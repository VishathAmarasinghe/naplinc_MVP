# Project Findings: Excalidraw Monorepo And HTML/CSS Preprocessor Proposal

## Overview

This repository is the **Excalidraw Monorepo**. It provides:

- **A reusable editor library** published as `@excalidraw/excalidraw` (React component).
- **A full-featured web application** in `excalidraw-app/` (the reference product experience similar to `excalidraw.com`).
- **Examples** in `examples/` that show how to embed the editor into other applications.

The drawing surface is implemented using **HTML5 Canvas**, not DOM-per-shape. The application UI (menus, dialogs, side panels) is standard **HTML/CSS**, built with **React**.

## Key Project Directories

### `packages/excalidraw/`

The core editor library. This is where the editor behavior, rendering pipeline, and UI components for the editor live.

Important concepts used by the editor:

- **Scene Model**: A list/map of elements (rectangle, ellipse, arrow, text, image, etc.) plus `appState` (zoom, scroll, theme, selection).
- **Rendering**: The scene model is rendered to one or more `<canvas>` layers by explicit render passes (not by DOM layout).

### `excalidraw-app/`

The reference web application built on top of the `@excalidraw/excalidraw` library. It adds product-level features such as:

- **Local-first persistence** (autosave in the browser).
- **Collaboration** integrations.
- Optional **AI features** (Text-To-Diagram, Diagram-To-Code) when configured with an AI backend.

### `examples/`

Integration templates for embedding the editor in other apps:

- **`examples/with-nextjs/`**: Shows how to embed Excalidraw in a Next.js app.
- **`examples/with-script-in-browser/`**: Shows a Vite + React integration using `@excalidraw/excalidraw`.

These are the best starting points if you want to **put Excalidraw into your own product**.

### `firebase-project/`

Firebase deployment configuration (rules, indexes, config) used by the reference app’s backend features.

Contains:

- `firebase.json`
- `firestore.rules`, `firestore.indexes.json`
- `storage.rules`
- `.firebaserc`

This folder is for **deploying Firebase rules/config** via the Firebase CLI. It is **not required** to run basic drawing locally, but it is relevant for certain collaboration/storage workflows.

## How The Canvas Works (High-Level)

Excalidraw uses an **element model** and renders to Canvas:

- When you create shapes (for example a rectangle), the editor:
  - Tracks an **in-progress element** (often via `appState.newElement`) while you drag.
  - Commits the element into the scene on pointer release.
  - Adds a history entry for Undo/Redo.

Rendering is separated into distinct responsibilities:

- **Static Scene Rendering**: Draws committed elements, background, and grid.
- **Interactive Rendering**: Draws selection outlines, handles, overlays, and other “fast-changing” visuals.
- **New Element Rendering**: During creation, a dedicated pass can render only the active new element to keep interaction smooth.

## How Saving Works

The canvas is not saved as pixels as the primary format. Excalidraw saves **structured data**:

- **Elements**: JSON objects for each shape (type, geometry, style, ids, etc.).
- **App State**: Zoom, scroll, theme, and other editor state (some fields cleaned for persistence).
- **Files**: Binary assets (images) stored separately (for example via IndexedDB in the reference app).

Main persistence/export routes:

- **Autosave in browser** (reference app): stores elements/appState in Local Storage and assets in IndexedDB.
- **`.excalidraw` file**: JSON export containing elements and appState (and files where appropriate).
- **PNG/SVG export**: visual exports, with optional embedded scene data in certain flows.

## Existing HTML Content Support (Embeds)

Excalidraw can display live web content using **embeddables**, which are rendered as **DOM overlays** (typically `<iframe>`), not painted inside the Canvas bitmap.

Important constraints:

- Canvas primitives (rectangles, text, arrows) are **not HTML** and cannot contain arbitrary DOM.
- Embeds can render HTML content, but they are treated as “embedded content,” not native shapes.
- The host app can customize or restrict embeds via:
  - **`validateEmbeddable`** (allowlist/validation)
  - **`renderEmbeddable`** (override rendering for embeddable elements)

## Your Requirement: HTML/CSS “Post” Converted Into Native Canvas Elements

### Goal

You want to take an **HTML + CSS post/card** (mostly `div` and `p` elements with custom CSS), and:

1. **Preprocess** it into Excalidraw-native elements (rectangles + text + groups).
2. **Discard HTML** after conversion.
3. Allow the user to **edit fully using the existing Excalidraw tools** (move/resize/recolor/text edit, Undo/Redo, save/export).

This is feasible if the preprocessor produces a valid Excalidraw scene representation (elements + optional appState adjustments).

### What The Preprocessor Must Do

The preprocessor’s responsibility is to generate:

- **Geometry**: \(x, y, width, height\) for each emitted element in scene coordinates.
- **Style**: Fill color, stroke color, stroke width, corner radius approximation, text properties (font size, color, alignment).
- **Hierarchy**: Grouping for the “post” so it moves as a single unit, while still allowing ungroup/edit when needed.

Suggested element mapping:

- **`div`** → `rectangle` element
  - background-color → fill
  - border → stroke + strokeWidth
  - border-radius → rectangle roundness (approximation)
- **`p` / headings** → `text` element
  - color, font-size, font-weight → closest supported text style
  - alignment → text alignment

### Recommended Strategy (To Avoid Rebuilding A Browser)

Do not attempt to parse and fully implement arbitrary CSS layout rules.

Instead, use one of these realistic strategies:

- **Template/Design-System Compiler (Most Predictable)**
  - Define a limited set of allowed classes/structures.
  - Convert known patterns (Card, Header, Body, Footer) into a fixed set of Excalidraw elements.
  - This yields stable conversions and consistent editability.

- **DOM-Measure Then Convert (Most Flexible)**
  - Render the HTML offscreen (hidden container).
  - Let the browser compute layout.
  - Read bounding boxes for each node, then emit Excalidraw elements matching those boxes.
  - Convert “visual boxes” rather than “CSS rules.”

Both strategies end with the same output: **native Excalidraw elements**.

### Known Limitations (Must Be Accepted Or Scoped)

- **Full CSS parity** is not realistic (flex/grid nuances, overflow, pseudo-elements, filters, shadows, complex typography).
- **Text layout** will not always match browser layout exactly due to font availability and different text measurement.
- **Export parity** depends on your final scene; once converted to native elements, exports behave like any other Excalidraw drawing.

## Integration Plan (Where This Fits In Your App)

If you are embedding Excalidraw in your own product:

- Implement a “Create Post From HTML/CSS” workflow in your host app.
- Run the preprocessor to produce Excalidraw elements.
- Insert them using the Excalidraw API (scene update).
- After insertion, rely on Excalidraw’s built-in editing, persistence, and export.

Optional extension:

- Store the original source (template id or HTML) in `customData` for re-generation, but this is not required if you truly want to discard HTML after conversion.

## Local Development (Repository)

From the repository root:

- Install dependencies:
  - `yarn`
- Run the reference app:
  - `yarn start`

Node requirement: **Node.js 18+**. Package manager: **Yarn Classic (v1)**.

