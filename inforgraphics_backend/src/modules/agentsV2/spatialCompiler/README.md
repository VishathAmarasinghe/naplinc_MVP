# Spatial Compiler (Phase 3)

One generic worker compiles each `SectionCompileJob` from the spatial blueprint into a `LayoutPatch`.

## Flow

1. `createLayoutScaffold` — empty `LayoutDocument` shell
2. `sectionScheduler` — `planSectionCompileJobs(spec, blueprint)`
3. `spatialCompilerWorker` — per-job compile (deterministic fallback by default; opt-in LLM via `useLlm: true`)
4. `patchMerger` — merge checkpoint (patches applied in worker)

## Tools (LLM path)

- `get_section_task`, `get_layout_pattern`, `get_component_spec`, `get_text_role_spec`, `get_grid_rules`
- `emit_layout_patch`, `validate_section_layout`, `submit_section_layout`

## API

- `POST /api/agents-v2/compile/run` — compile from spec + blueprint
- `POST /api/agents-v2/pipeline/compile/run/stream` — full brief → layout document stream

Section IDs are opaque strings from the Strategy Agent (e.g. `opening`, `data-proof`, `closing`).
