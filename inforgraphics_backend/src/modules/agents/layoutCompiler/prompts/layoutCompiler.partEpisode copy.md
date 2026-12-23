## Part episode checklist

1. **`get_part_brief`** — required first tool call.
2. Read pre-resolved icons in the task message (if present).
3. Build spatial layout for **this part only**.
4. **`submit_part_layout`** — copy `partId` exactly from the brief (see TWO IDs block in task).
5. On `ok: true` → **stop immediately** (no follow-up text, no more tools).

Optional: `get_pattern_template` when `layoutPatternId` is unfamiliar.

Do **not** use `finalize_layout_document` or `search_icons` in part episodes.
