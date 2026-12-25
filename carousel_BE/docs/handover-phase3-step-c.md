# Handover: phase 3, step C (the chat can use every design tool)

*Written 2026-12-25, finished the same day. Plan: `carousel-frontend-plan.md`, section 5.10 B and "Step C" in section 7 (with "Result of step C").*

## 1. Where it stands

Step C is built and tested. **Nothing is committed**: everything lies in the working folder, on branch `carousel/phase-3` (last commit `1456b7e`). Nothing was paid; all tests use a scripted model.

| Part | Where |
|---|---|
| Code that changes parts, shared by editor and server | `packages/hands`; `src/bench` + `src/node` run it in the server's browser |
| Tools of the chat | `packages/agent/src/tools/`: `background`, `arrange` (also `add_part`), `brand`, `useTemplate`, `makeReadable`, `makePicture`; `told.ts` has the shared answers |
| Arguments of the tools, list `CHAT_TOOLS` | `packages/schema/src/llm/agentTools.ts` |
| Instructions of the chat agent, version 10 | `prompts/chat_agent.md` |
| Hand and chat compared | `carousel_maker_frontend/e2e/`: `by-chat.ts` (how), `chat-tools`, `chat-parts`, `brand-kit` |

## 2. What was tested

| Check | Result |
|---|---|
| Server tests | 1284 of 1284 |
| Editor unit tests, types of both projects, lint of the carousel editor | 29 of 29, no errors |
| All browser tests, 143, in one run | 141 passed. The other two passed when repeated, see below |

- `chat.spec.ts`, "a change about the selected part": waited 5 s for an answer. Passed 3 of 3 afterwards. Tests now wait up to 15 s.
- `drag-all.spec.ts`, "Real 4, half 2": still said "Saving" after 2 minutes. **The cause is not known.** It passed four times afterwards, three of them at the same time. The code that saves was not changed in step C. If it comes back: a save request has no time limit (`lib/carousel/api.ts`), so one that never gets an answer would hold up all others.
- The browser tests use 3 workers instead of 5. With 5 this computer was so busy (load 86) that five tests failed only for time.

**Tested only by the server tests, with no comparison of its own:** back to its place, ungroup, showing a hidden part, size of one side, the layer steps other than "behind the words", most settings of a background layer (strength, size, fade, focus), a single font. They run the same shared code.

## 3. What comes next

1. Commit, when the owner says so.
2. The owner reads the instructions (`prompts/chat_agent.md`) before the paid test of step D.
3. Step D.

## 4. What the owner has said or decided

- Only gpt-6-luna, never sol or terra. Images: gpt-image-2.6-flare.
- The owner wants to be asked before live runs, because they cost money.
- Everything of 5.10 as recommended: a wish quoted from the message beats a hand edit, but never the padlock; at most one pattern per look.

Not part of step C, and untouched: `design-samples/`, `visual-builder/docs/design-tools-and-templates-plan.md`, `visual-builder/tsconfig.tsbuildinfo`.
