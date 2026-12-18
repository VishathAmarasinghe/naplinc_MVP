# Agent edits the design as HTML/CSS; JSON is regenerated

Date: 2026-12-18. Status: **approved direction, deferred**. Build it after spec 05 Task 7 (the converter) has landed, as spec `05b-html-editing.md`. Until then the chat agent keeps the current flow: JSON edit operations (`apply_edit`) plus the design review (spec 04b).

## Intent

In live runs the chat agent fixed layout problems poorly. It edits a JSON document through small operations, and it guessed. For example, it set `max-width: 952px` on a title box that was already 952px wide, set an SVG height attribute on an underline that flex layout had squeezed, and moved a line by 48px and then 56px. Models are most fluent in HTML and CSS, which is the format they were trained on and the format our generation step (spec 05) already writes. The user's decision: the agent changes the design as HTML/CSS; code turns the result into the new JSON version; Undo restores the previous version, as it does today.

## Goals

- The agent reads a page as clean HTML/CSS and changes it with small find-and-replace edits, the way a developer edits code.
- Code turns the edited HTML into JSON automatically. The JSON stays the single source of truth, so the renderer, canvas, checks, export and versions are unchanged.
- Everything the JSON flow guarantees still holds: locked (hand-edited) fields are skipped and reported, every change is checked by the allow-list, one message makes one version, Undo restores the previous version, and the change card lists changes in plain words.
- The design review and polish rounds (spec 04b) work the same with the new tool.

## Non-goals

- No change to how designs are stored, rendered or versioned.
- No free-form rewrite of whole pages in chat. Generation (spec 05) still writes whole pages.
- Smart block contents, image crops and filters, theme tokens, pages and format are not edited as HTML; `apply_edit` stays for those.

## Anti-goals (failure even if it "works")

- An edit that changes nothing in the HTML produces operations (the round trip must be exact).
- A hand-edited field is overwritten because the agent's HTML had the old value.
- Small edits get slower or more expensive than today (target: "make this bolder" still about 5 s).
- HTML from the model reaches the renderer without the sanitiser.

## Approaches considered

- **A. JSON operations only (today).** Safe and cheap, but the model edits an unfamiliar format and guesses.
- **B. The agent rewrites whole pages as HTML.** Familiar to the model, but slow (every edit outputs a whole page), costly, and every rewrite risks unintended changes.
- **C. HTML find-and-replace edits, converted and compared (chosen).** The model edits familiar HTML in small pieces; code converts the page and compares it with the current JSON to get ordinary operations, which go through the existing path.
- **D. Show the measured layout (real positions, sizes, line breaks) next to the JSON.** Considered as a smaller step. The user preferred C. Screenshots and the design review keep giving the agent visual feedback, and measured numbers can be added to the HTML view later if the live comparison shows the need.

## Design

### The design HTML view

- `toDesignHtml(design, pageId)` emits a page in the same HTML dialect the spec 05 design node writes, which the converter reads:
  - inline styles with `var(--token)` colours;
  - `data-name` and `data-role`;
  - text marks as `span[data-mark]`, `b` and `em`;
  - SVG as SVG.
- Every element carries `data-vb-id="<node id>"`, so identity survives the round trip.
- Images, icons and smart blocks appear as single placeholder tags with their id: `data-image`, `data-icon`, and `data-block-ref="<id>"`. The agent may move, size and style a placeholder, but not edit inside it.
- Round-trip rule: converting `toDesignHtml(page)` back gives exactly the same page. A test over the sample design, the converter fixtures and saved projects enforces this.

### The tools

- `read_html { pageId }` returns the page's design HTML, inside `untrusted()`.
- `edit_html { pageId, summary, edits: [{ find, replace }] }` applies exact text replacements to the page's current design HTML, in order.
  - Each `find` must occur exactly once.
  - A failed edit stops the call and changes nothing, and the result says which edit failed and why.

### From HTML back to operations

1. Apply the edits to the page HTML.
2. Run `sanitise` (spec 05 Task 6). Lost items are reported in the tool result.
3. Run `toDesignPage` in an id-preserving mode (spec 05 Task 7 gains `keepIds`):
   - a `data-vb-id` that exists on this page keeps its id;
   - any other id is replaced with a fresh one (ids from the model are never trusted otherwise).
4. Run `diffPage(oldPage, newPage)`, which compares the two pages and returns ordinary operations:
   - `set style.*` and `set attrs.*`;
   - `setRuns`;
   - `insert`, `delete` and `move`;
   - `replace` for a placeholder whose kind changed.
5. Apply the operations to the draft with `Draft.apply`, as `apply_edit` does:
   - locked fields are skipped and reported;
   - the polish text guard applies;
   - new layout errors are reported.

From there everything is today's flow: one commit per message, a version with author `agent`, Undo, the change card, the review gate.

### What the agent sees

- The prompt tells the agent to use `edit_html` for layout, spacing, sizes, alignment, structure and styling, and `apply_edit` for theme colours, images, smart block contents, pages and format.
- The design skills are unchanged.
- The polish message (spec 04b) includes the HTML of the parts it names, instead of their JSON.

## Constraints

- The sanitiser's allow-list and limits (`MAX_HTML_BYTES`, `MAX_ELEMENTS_PER_PAGE`) apply to every edit.
- Text from the design is passed inside `untrusted()`.
- Strict LLM schemas in `packages/schema/src/llm/` (no optional fields).
- Designs change only through `applyBatch`.

## How we will know it is better

Rerun the spec 04b live test ("Make the title 96px so it stands out") and S11 with the new tool, and compare with the baseline recorded on 2026-12-18 with JSON operations:
- 3 reviews and 2 polish rounds, none passed;
- 75 s and $0.030;
- underline unsquashed only after a fix hint;
- the title's phrase break never fixed.

Measure:
- how many reviews pass;
- how many findings get fixed;
- time and cost;
- how often the agent picks `edit_html`.

Keep `edit_html` as the default only if it does better.

### Calls made while writing this (check these)

- **A copied element.** If the agent copies an element, its `data-vb-id` appears twice. The first occurrence in document order keeps the id; the copy gets a fresh one, so it becomes an `insert`.
- **Placeholders keep their contents.** A `data-block-ref`, `data-image` or `data-icon` tag maps back to the existing node. Only its style, size and position can change; its data, crop and icon id come from the current node, whatever the HTML says.
- **A stale `find`.** `find` is matched against the page's HTML built from the *current draft*, including edits made earlier in the same message. If the agent edits from an old read, the edit fails and the agent must read again.
- **Order of operations.** `diffPage` sends deletes first, then inserts and moves (parents before children), then sets. Each operation goes through `Draft.apply`, so a skipped locked field does not stop the rest.

## Left to the builder

- The exact HTML dialect details beyond what spec 05's converter reads.
- Whether `read_html` covers one page or one part (start with one page; pages are small).
- How to show a placeholder's size and position in the HTML so the agent can move it without editing its contents.
