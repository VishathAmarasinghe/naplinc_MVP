# DesignDocument (Phase 2)

`DesignDocument` is the Phase 2 output format: a **nested, layout-aware** JSON tree derived from the stabilized iframe DOM snapshot.

Key characteristics:

- **Class-name agnostic**: relies on browser-computed styles (`getComputedStyle`), not selector naming.
- **Nested tree**: `children[]` is the primary structure.
- **Layout-aware**: stores `layoutMode` (`absolute` | `flex` | `grid`) plus flex/grid metadata when present.
- **Measured geometry preserved**: `measured` stores the absolute artboard bbox from the iframe; `layout` is parent-relative.

Current implementation:

- `exportDesignDocumentFromSnapshot(snapshot)` converts `DomSnapshot` → `DesignDocument`.
- Rich text runs (`runs[]`) are **planned** for later phases.

