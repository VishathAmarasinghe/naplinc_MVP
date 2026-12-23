# Infographic Footer Template Library

Closure-band templates for LinkedIn infographics. Mirrors the [Header Template Library](./INFOGRAPHIC_HEADER_TEMPLATE_LIBRARY.md) architecture (`ftr-*` IDs, manifest + HTML + CSS, dev gallery).

## Phase 0 (complete) — 12 templates, groups A–C

Foundation: types, render, validate, merge, dev gallery at `/dev/footer-templates`.

## Phase 1 (complete) — 30 templates, groups A–E

| Group | Count | Role |
|-------|------:|------|
| **A — Simple** | 6 | Quiet takeaway / body notes |
| **B — CTA band** | 6 | Conversion-focused closure |
| **C — Creator** | 6 | Follow, handle, engagement |
| **D — Proof** | 6 | Metrics, attribution, disclaimer |
| **E — Premium** | 6 | Branded / glass / badge closures |

### Phase 1 additions

**Group A:** `ftr-a-05-left-aligned-note`, `ftr-a-06-centered-body-quiet`

**Group B:** `ftr-b-05-cta-subline-stack`, `ftr-b-06-dual-pill-row`

**Group C:** `ftr-c-05-comment-prompt`, `ftr-c-06-logo-handle`

**Group D:** `ftr-d-01-single-metric` … `ftr-d-06-dual-metric`

**Group E:** `ftr-e-01-logo-bar` … `ftr-e-06-spotlight-closure`

### Phase 1 library features

- `filterFooters()` — agent-ready catalog filtering by `closureIntent`, group, tags, visual weight
- `composeFooterDocument()` — swap footer on canvas while preserving body
- `composeInfographicDocument()` — `{ header?, bodyHtml?, footer? }` → full artboard
- Catalog entries include `closureIntent` + `selectionHints`
- Shared CSS: `footer-metrics.css`, `footer-premium.css`

## Commands

```bash
cd inforgraphics_frontend
npm run templates:footers:generate
npm run templates:footers:validate
npm run dev   # http://localhost:3001/dev/footer-templates
```

## Agent routing (closure intent)

| Content plan intent | `closureIntent` | Example template |
|---------------------|-----------------|------------------|
| `motivational_closure` | `conversion` | `ftr-b-02-dark-contrast-band` |
| Creator growth post | `follow` | `ftr-c-04-newsletter-pill` |
| Educational takeaway | `takeaway` | `ftr-a-03-headline-subline` |
| Case study / proof | `proof` | `ftr-d-01-single-metric` |
| Source / credit | `attribution` | `ftr-d-03-source-credit` |
| Compliance note | `disclaimer` | `ftr-d-05-disclaimer` |
| Branded creator post | `premium` | `ftr-e-02-glass-card` |

## Document stack

```
header (hdr-*)
  ↓
body[] (cards, svg-diagrams, bdy-*)
  ↓
footer (ftr-*)
```

Phase 2: wire `composeInfographicDocument` into main editor + agent tools.
