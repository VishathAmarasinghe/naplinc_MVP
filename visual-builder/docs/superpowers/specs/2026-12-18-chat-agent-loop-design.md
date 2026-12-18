# Chat agent as a think–act–look loop

Date: 2026-12-18. Replaces the router design in `specs/04-agent-foundation.md` Tasks 3–10. Task 1 (Playwright measurer) and most of Task 2 (model client) stay.

## Intent

The chat should behave like an agent, not a router. Today's spec 4 makes one cheap call that picks one tool, runs a fixed pipeline and stops. The user wants the chat to **think, act, and look at the result**, repeating until the request is done. "Looking" means the agent can take a **screenshot of the server render** (Playwright, already built in Task 1) whenever it decides it needs to see the output, and the image goes into its conversation so it reasons about what it sees.

Why: requests like "make the title stand out more" or "fix whatever looks off on page 2" need several steps and a visual judgement that one routed call cannot make.

## Goals

- One agent loop per chat message: the model chooses tools, sees their results, and decides the next step or answers.
- The agent can screenshot any page of its working design and see the image.
- The agent can make several edits in one message and correct its own mistakes after measuring or looking.
- Every step is visible in the chat (step list) and in the Debug run view (model, tokens, cost, time, screenshots).
- A simple edit ("make this bolder") still lands in under 8 seconds.

## Non-goals

- No planner, to-do list, subagents or long-term memory (the architecture doc's Deep Agents verdict stands).
- No parallel tool calls; steps run one at a time.
- The generation graph (spec 5) stays a fixed workflow. The agent will start it as a tool once spec 5 exists.
- The agent does not see the user's browser canvas. It sees the server render, which uses the same renderer and fonts.

## Anti-goals (failure even if it "works")

- The agent changes a part the user edited by hand (locked).
- A failed run leaves a half-applied edit in the design.
- A loop that runs away on steps or cost.
- A rendered design that reaches the network (the measurer already blocks this).

## Approaches considered

| | How the agent sees | Trade-off | Verdict |
| --- | --- | --- | --- |
| **A. Agent sees the image** | `screenshot` tool; the PNG goes into the agent's own conversation | Sees exactly what a user sees and reasons directly; images make later steps cost more | **Picked by the user** |
| B. Separate "eyes" model | `screenshot` sends the PNG to the vision tier, which returns a text description | Small, cheap loop; the agent only knows what the describer mentioned; an extra call per look | Not chosen |
| C. Code screenshots after every edit | No choice for the agent | Predictable; not intelligent, and simple edits pay for images | Not chosen |

## Design

### The loop

```
message ──► code shortcuts? (undo / stale selection) ──► answer directly
   │
   ▼
agent step (model call with tools) ──► tool calls? ── no ──► final reply ─► commit draft once ─► change card
   ▲                                       │ yes
   └──── tool results (text, or image) ◄───┘   (max 8 tool calls, 4 screenshots, cost cap)
```

1. Build the context (below) and call the model with the tool list.
2. If the reply has a tool call, run it against the **working draft**, append the result, and call the model again.
3. A reply with no tool call is the final answer. Questions back to the user are simply final answers.
4. Commit the draft once (see Working draft), emit `ops_applied`, stream the reply, emit `cost_update` and `done`.

### Tools (strict Zod schemas in `packages/schema/src/llm/agentTools.ts`, no optional fields)

| Tool | Args | Returns to the agent |
| --- | --- | --- |
| `read_design` | `{}` | `outlineDesign(draft)`: one line per named or text node (id, role, size, colour, text, locks) |
| `read_part` | `{ id }` | The node subtree as JSON with `locked` shown, capped at 8 KB per node; "not found" for unknown ids |
| `check_layout` | `{ pages: string[] }` (empty = all) | Layout `CheckItem`s for the draft (render + measure) |
| `screenshot` | `{ pageId, detail: 'low' \| 'high', hideText: boolean }` | The 1080×1350 PNG of the draft page, as an image the model sees |
| `apply_edit` | `{ summary, ops: LlmOp[] }` | Applied lines (`describeOp`), skipped lines (`describeSkipped`, e.g. locked or missing), invalid ops with reasons, and layout errors new since the message started |
| `undo_last_version` | `{}` | Restores the previous saved version. Refused with a reason if the draft already has changes in this message |

`LlmOp` is the edit schema already in spec 4 Task 6. `generate`, `restyle` and `export` are registered as tools by specs 5 and 6.

### Working draft

- The loop works on an in-memory copy of the design. `apply_edit`, `check_layout`, `screenshot`, `read_*` all see the draft.
- All ops from the message are committed **once** at the end with `applyBatch(ops, { baseVersion, author: 'agent', label })`. On 409 (the user edited meanwhile), reload and re-apply the same ops once; the commit result is what the change card shows.
- Result: one new version per message, one change card, one Undo (existing `revertEntry`).
- An API failure (`ModelUnavailableError`, a thrown tool) commits **nothing**.
- Hitting the step limit or the cost cap is a normal stop and the draft is committed. At the step limit the model gets one last call **without tools** to write its reply. At the cost cap no further call is possible, so code writes the reply from the applied changes and the remaining layout errors.
- A tool can end the turn (`endTurn`). `generate` does this: the draft is committed, the tool's text is the reply, and the generation graph (spec 5) takes over through its question, brief and pick cards. After a concept is picked, the next chat message goes to the agent loop again.

### Screenshots

- `measurer.screenshot(serverRender(draft page), { hideText })` from Task 1.
- `detail: 'low'` by default per the prompt; `high` when the agent needs to inspect fine detail.
- Each PNG is saved to `runs/<runId>/shots/<n>-<pageId>.png` for the Debug view.
- Only the latest 2 images stay in the conversation; older ones are replaced with the text `[earlier screenshot of <pageId> removed]` to cap cost.
- User messages are the one place images are accepted on every OpenAI API, so the tool result says "Screenshot of <pageId> attached below." and the loop adds a user message carrying the image right after it. Always done this way, so there is one code path.

### Context and prompt (`prompts/chat_agent.md`, versioned header)

Fixed first, for prompt caching: role, tool-use rules, allowed `set` paths, tokens only as `$name`, typeScale steps, brand voice, lock rules ("locked fields will be skipped; tell the user instead of retrying"), when to look ("after visual or layout changes, take a screenshot before answering; for questions, don't"). Then per request: design token names, selection summary, last check summary, last 6 chat messages, the message. Design text and user content go inside `<untrusted_source>` tags.

### Code shortcuts (no model call)

- `/^\s*(undo|undo that|undo it)\s*[.!]?\s*$/i` → undo directly.
- A selection was sent but its node no longer exists → "Select a part on the canvas first, then ask again."
- An empty design with a message over 3 words → `generate` (until spec 5: "That isn't available yet in this prototype.").

### Limits (constants in `packages/schema/src/constants.ts`)

- `AGENT_MAX_STEPS = 8` tool calls per message.
- `AGENT_MAX_SCREENSHOTS = 4` per message; a fifth returns "screenshot limit reached".
- Cost cap: existing `COST_CAP_USD.single` per message.
- Busy project → 409 `{ error: 'busy' }`; client disconnect → the run finishes and saves (unchanged from spec 4).

### Models

- New node `chat_agent` → `cheap` tier (`gpt-5-mini`, accepts images) in `workspace/models.json`. Swappable to `strong` there without code changes.
- Nodes `route`, `edit_selection`, `edit_design`, `explain` are removed from the map (the agent covers them).
- `ModelClient` gains `step(ctx, { system, messages, tools }) → { message: { text, toolCalls }, cost }`: tools bound with strict schemas, `parallel_tool_calls: false`, same retries, timeout, budget and trace as `structured`. `FakeChatModel` gains scripted tool-call responses.

### Framework

A plain loop in `@vb/agent` that calls `ModelClient.step`, not a prebuilt LangGraph agent. Reason: prebuilt agents call the model directly, which would bypass our traces, cost tracking, retries and fake model. This loop has no interrupts or checkpoints, which is what LangGraph would add. The generation graph (spec 5) still uses LangGraph. **This changes the architecture doc's framework row for the chat agent.**

### Chat panel and Debug

- Step events gain an optional `label`: "Reading the design", "Looking at Headline", "Checking layout", "Looking at page 2", "Applying 3 changes". Any text the model writes alongside a tool call shows as a muted note.
- The change card is unchanged: applied lines, skipped lines muted, one Undo.
- Debug run tab: one trace row per model step, screenshot thumbnails per step, total cost and time.

### Tests (fake model unless `*.live.test.ts`)

- Loop: `read_design` → `apply_edit` → `screenshot` → text gives one commit and events in order.
- The image from `screenshot` is in the next model call; with 3 screenshots only the latest 2 images remain.
- Step limit: a model that keeps calling tools stops at 8, gets a final no-tools call, and commits.
- Unknown ids come back skipped `missing`; locked fields come back skipped and described as hand-edited.
- 429 mid-loop: retries, then a friendly error and no commit.
- Stale selection gives the select-first reply with no model call; "undo that" makes no model call.
- 409 on commit reloads and re-applies once; busy and disconnect behave as in spec 4.
- S11 with the fake model: the hand-edited title is skipped after "make all text punchier".
- Live: "make this bolder" on a selected headline completes in under 8 s and $0.02; "make the title stand out more" finishes within 8 steps.

## What changes elsewhere

- `specs/04-agent-foundation.md`: Task 2 adds `step` and fake tool calls; Task 3 becomes the loop; Task 4 (router) is replaced by the agent prompt and tools; Task 5 keeps undo (explain becomes the agent's own answer); Task 6 becomes `apply_edit` on the draft plus the single commit (the automatic retry goes, because the agent decides); Tasks 7–8 become `read_part` / `read_design` (`outlineDesign` is kept); Tasks 9–10 as above.
- `docs/architecture.md`: Agent design ("chat agent on top" bullet), Chat agent tools table, Framework decision row, Model routing line, build step 4 line.

## Left to the builder

- The exact LangChain API for binding strict tools and reading tool calls in the installed version.
- Measured token cost of a low and a high detail screenshot, recorded in the trace.

## Calls I made (check these)

1. One commit per message from a working draft (vs a commit per edit).
2. Step limit 8, screenshot limit 4, latest 2 images kept in context.
3. Step limit and cost cap commit the draft; API failures commit nothing.
4. The cheap model runs the loop.
5. A plain loop instead of a prebuilt LangGraph agent.
6. A stale selection is handled by code, not by the model.
