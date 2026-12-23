# Shared agent tools (Phase R0)

Canvas context and read-only template catalog tools used by Content Strategist and Layout Compiler agents.

## Tools (Phase R0 — read-only)

| Tool | Description |
|------|-------------|
| `get_canvas_context` | Fixed iframe canvas size + header/body/footer band model |
| `list_header_templates` | Filter `hdr-*` catalog (metadata) |
| `list_footer_templates` | Filter `ftr-*` catalog (metadata) |
| `list_card_templates` | Filter `crd-*` catalog (metadata) |
| `list_html_diagram_templates` | Filter `diag-*` HTML diagram catalog |
| `filter_svg_diagrams` | Filter SVG diagram registry entries |

## Planned (Phase R2 — body composition)

| Tool | Description |
|------|-------------|
| `preview_card_html` | Return rendered `crd-*` HTML for a cell |
| `preview_html_diagram_html` / `preview_svg_diagram_html` | Diagram fragments |
| `bind_*_slots` | Apply ContentPlan copy to template slots |
| `finalize_post_design` | Body layout + assembled template HTML → `PostDesignSpec` |

See `docs/infographics/agents/AGENTS_TEMPLATE_COMPOSITION_REFACTOR_PLAN.md`.

## HTTP (debug)

Base path: `/api/agent-catalog`

- `GET /canvas?preset=linkedin_1_1`
- `GET /headers?group=B&limit=10`
- `GET /footers?closureIntent=conversion`
- `GET /cards?infoFormat=stat_list`
- `GET /diagrams?diagramType=timeline_horizontal`
- `GET /svg-diagrams?diagramType=chronology&limit=10`
- `GET /summary`

## Tests

```bash
npm run test:catalog-tools
npm run test:content-plan
```

Catalog JSON is read from `inforgraphics_frontend/public/templates/*/catalog.json`.
