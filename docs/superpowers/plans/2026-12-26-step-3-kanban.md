# Step 3: Kanban — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The team sees all its posts on a board, one column per status. It moves them between columns and puts them in the order it wants. Owners and admins create their own statuses and review steps.

**Architecture:** The board adds no new way to change a post. Dropping a card calls one of the actions that exist (save, request, edit, override) or the one new action, *skip a step*. For each card the server says what a drop on each status means; the frontend only shows it. The place of a card is one number on the post, separate from its content and status. Statuses get their own small module. A lock per workspace keeps changes to statuses apart from changes to posts.

**Tech Stack:** as in step 2: Express 4, TypeScript 5.3, Prisma 6, Postgres 16, zod 3; Next 16, React 19, shadcn/ui on Base UI. Dragging uses the browser's own drag and drop. Backend tests are `*.spec.ts` with `node:assert/strict`.

**Spec:** `docs/superpowers/specs/2026-12-26-naplinc-main-app-design.md`, sections 5.2, 5.4, 6, 7, 9 and 10.

**Done when:** a workspace adds "Client review" and uses it; no drag can create a state that the rules forbid.

## Global Constraints

- No new npm packages. No test and no step in this plan calls OpenAI or LinkedIn. Mail from tests goes only to Mailpit (`-r ./src/shared/testing/useLocalMail.ts`).
- **Run tests only through the scripts in `package.json`.** Never run every `*.spec.ts`: `agent2/tool-integration` calls OpenAI.
- Rules look at a status's **group**, never at its name. The backend decides and checks again on every action, whatever the board showed.
- **Lock order:** first the workspace's status lock (shared for posts, exclusive for statuses), then the post's row, then everything else. Statuses are read after the lock, inside the transaction.
- Every status change of a post raises `revision` and writes a history entry. A new place inside a column does neither, and leaves `updatedAt` alone.
- Every group keeps at least one status; Published has exactly one; at most 12 in a workspace.
- Refusals as before: `401`, `403 {"error":"Forbidden"}`, `404`, `400 {"error": "<sentence>"}`, `409` with the present post.
- Work on branch `main-app/step-3-kanban`, started from `main` (278a94e or later). `npm run build` must pass in `backend/` and `frontend/` after every task.
- Schema through `npx prisma generate` and `npx prisma db push`; additions only. Do not run `prisma format`: it re-aligns the whole file.

## Review Focus

1. A card reaches Approved without approval, by any drag, menu entry or direct API call: never → Tasks 1, 4.
2. A status is deleted while someone moves a post into it: the post ends in an existing status, without a server error → Task 2.
3. Someone drags a card while its writer is typing: no text is lost, and the writer gets no "two versions" window for a mere move → Task 5.
4. The board refreshes during a drag or an open dialog: the card does not jump, and an old answer never replaces a newer one → Task 6.
5. A step is skipped: its reviewers are told, their links end, and the history says who did it and why → Task 3.
6. A client opens `/board` or its API: sees nothing → Task 4.
7. Two people sort the same column at the same moment, or one place is used again and again: no card is lost, every card has a clear place, no server error → Task 4.

## How it works

What a drop on a column does:

| Card is in | Preparing | Review | Ready | Published |
|---|---|---|---|---|
| **Preparing** | `MOVE` | `REQUEST` | approval not required: `MOVE`; required: `OVERRIDE` for Owner and Admin, else refused | refused |
| **Review** | `EDIT` | later step: `SKIP` for Owner and Admin, else refused; earlier step: refused | `OVERRIDE` for Owner and Admin, else refused | refused |
| **Ready, not approved** | approval required: `EDIT`; not required: `MOVE` | `REQUEST` | `MOVE` | refused |
| **Ready, approved** | `EDIT` | refused | `MOVE` | refused |
| **Published** | refused | refused | refused | – |

| Action | What the person sees | API |
|---|---|---|
| `MOVE` | the card moves at once | `PATCH /posts/:id {revision, statusId}` |
| `REQUEST` | the request dialog from step 2; always starts at the first step, whichever review column was hit | `POST …/approval/request` |
| `EDIT` | a question, if it ends a review or an approval; then the card lands where it was dropped | `POST …/approval/edit {revision, statusId}` |
| `SKIP` | asks for a reason | `POST …/approval/skip {revision, statusId, reason}` (new) |
| `OVERRIDE` | asks for a reason | `POST …/approval/override {revision, reason, statusId}` (`statusId` is new) |

### The order inside a column

- **Newest on top** is the default: a new post, and every card that comes into a column, goes to the top.
- **Anyone in the team can drag a card to another place**, in its own column or while moving it to another one. The order is the same for everybody and stays until someone changes it. Clients have no board.
- Sorting inside a column is allowed for every card, also for those of other writers and in Review and Published: it changes neither the post nor its status. Moving to another column follows the table above.
- Editing the text does not move a card. Otherwise a place chosen by hand would be lost with the next saved word.

How it is stored: `boardRank`, a number; the highest is on top. A card that arrives gets the present time in milliseconds, or one more than the top card if that is higher. A card dropped between two others gets the middle of their numbers. When no number fits between them any more, the column is numbered anew once.

## Data model (Task 1)

- `PostEventType` gains `STEP_SKIPPED`.
- `Post` gains `boardRank Float @default(0)` and `@@index([statusId, archivedAt, boardRank])`.
- Posts that exist get their rank once from `updatedAt`, with `backend/prisma/backfill-board-rank.sql` (`UPDATE posts SET "boardRank" = extract(epoch from "updatedAt") * 1000 WHERE "boardRank" = 0`). It can be run again without harm. **It must also be run on every other database after `prisma db push`.**

Nothing else. `PostStatus` has all it needs. That a step was skipped follows from the round: the step lies before `currentStep` and is not done. The reason stands in the history entry.

## API

Under `/api/workspaces/:workspaceId`:

| Route | Body → answer |
|---|---|
| `GET /posts/board?authorId&profileId&waiting&perColumn` | → `{board}`; needs `posts.readAll` |
| `POST /posts/:postId/place` | `{statusId, belowId}` → `{ok: true}`; needs `posts.create`. `belowId` is the card directly above the new place, `null` for the top |
| `POST /posts/:postId/approval/skip` | `{revision, statusId, reason}` → `{post}` or 409; needs `approval.override` |
| `POST /posts/:postId/approval/override` | gains `statusId?`, a Ready status |
| `GET /statuses` | → `{statuses: StatusDto[]}`; needs `posts.create` |
| `POST /statuses` | `{group, name, color}` → 201 `{statuses}` |
| `PATCH /statuses/:statusId` | `{name?, color?}` → `{statuses}` |
| `PUT /statuses/order` | `{group, statusIds}` → `{statuses}` |
| `DELETE /statuses/:statusId?moveTo=` | → `{statuses}` |

The four changes to statuses need `workspace.manage` and always answer the whole list.

```ts
type DropCode =
  | 'MOVE' | 'REQUEST' | 'EDIT' | 'SKIP' | 'OVERRIDE'
  // refused
  | 'NOT_YOURS' | 'NEEDS_APPROVAL' | 'IS_APPROVED' | 'STEP_BACK' | 'NO_SKIP' | 'NOT_A_STEP' | 'ONLY_BY_POSTING' | 'PUBLISHED';

type BoardCard = PostListItem & {
  revision: number;
  /** By status id, for every status but its own. Inside its own column every card can be sorted. */
  drops: Record<string, DropCode>;
  /** This person is asked and has not answered. */
  waitsForMe: boolean;
};
type Board = {
  columns: { id: string; group: PostStatusGroup; name: string; color: string; total: number; cards: BoardCard[] }[];
};

type StatusDto = {
  id: string; group: PostStatusGroup; name: string; color: string;
  posts: number;        // archived ones too
  inOpenReview: boolean; // a step of an open round
};
```

---

### Task 1: Rules of the board and of statuses

**Files:**
- Create: `backend/src/modules/posts/boardRules.ts`, `boardRules.spec.ts`; `backend/src/modules/statuses/statusRules.ts`, `statusRules.spec.ts`
- Modify: `backend/prisma/schema.prisma`, `backend/package.json` (`test:board`)

**Interfaces, all pure:**

```ts
dropCode(
  card: { group: PostStatusGroup; statusId: string; canEdit: boolean; approved: boolean;
          round: { currentStep: number; stepOf: Record<string, number> } | null },
  target: { id: string; group: PostStatusGroup },
  rules: { approvalRequired: boolean; mayOverride: boolean },
): DropCode

rankAtTop(highest: number | null, now: number): number      // max(now, highest + 1)
rankBetween(above: number, below: number | null): number | null   // null: no number fits, number the column anew

STATUSES_MAX = 12; STATUS_NAME_MAX = 40;
inBoardOrder(statuses)                       // by group (Preparing, Review, Ready, Published), then sequence
addProblem(statuses, group, name): string | null
renameProblem(statuses, id, name): string | null
orderProblem(statuses, group, statusIds, hasOpenRounds): string | null
deleteProblem(statuses, id, { posts, inOpenReview, moveTo }): string | null
```

Decisions:
- Order of the checks in `dropCode`: Published card, Published target, `NOT_YOURS`, then the table above. A review column that is not part of the card's round (added after the request) is `NOT_A_STEP`.
- Names are trimmed, 1–40 characters, one line, unique in the workspace without regard to capital letters. Colours are `#rrggbb`.
- `orderProblem`: the list must hold exactly the statuses of the group. For Review it is refused while any round is open.
- `rankBetween` answers `null` when the middle equals one of the two numbers or the gap is below 0.01. Below the last card it is `above - 1000`.
- `deleteProblem`, in this order: last of its group; Published; step of an open round; posts inside but no `moveTo`; `moveTo` in another group or itself.

- [ ] **Step 1: Write the failing tests.** `boardRules.spec.ts` has one row per cell of the table, each for Owner and Team Member, approval on and off. For the ranks: top, middle, bottom, equal numbers, and 100 cards one after another into the same gap until `null`. `statusRules.spec.ts`: 12 statuses, "draft" next to "Draft", empty and 41-character names, second Published, each refusal of `deleteProblem`. Add `test:board`. Run → FAIL. Implement → PASS.
- [ ] **Step 2:** Add the enum value, the column and the index, `npx prisma generate`, `npx prisma db push`, then `npx prisma db execute --file prisma/backfill-board-rank.sql --schema prisma/schema.prisma`. Look at `git diff prisma/schema.prisma`: only additions. No post has rank 0.
- [ ] **Step 3:** Commit: `board: rules for drops and statuses`

### Task 2: Statuses: lock and API

**Files:**
- Create in `backend/src/modules/statuses/`: `statuses.service.ts`, `statuses.controller.ts`, `statuses.validation.ts`, `statuses.routes.ts`, `statuses.db.spec.ts`
- Modify: `posts/postRecords.ts` (`lockPost`, `ensureStatuses`), `posts/posts.service.ts` (`createMany`), `approval/approval.service.ts` (`request`), `approval/approvalSettings.service.ts` (`save`), `workspaces/workspaces.routes.ts`, `backend/package.json` (`test:board:db`)

**Interfaces:**

```ts
// postRecords.ts
lockStatuses(tx, workspaceId, mode: 'SHARED' | 'EXCLUSIVE'): Promise<void>  // pg_advisory_xact_lock[_shared](hashtextextended(workspaceId, 0))
lockPost(tx, postId)      // now takes the shared status lock of the post's workspace first
readStatuses(tx, workspaceId): Promise<PostStatus[]>   // in board order
```

Decisions:
- Today `request()` and `approvalSettings.save()` read the statuses before their transaction. With statuses that can be deleted, this can end in a server error. Both read them after the lock from now on. `createMany` takes the shared lock too.
- The lock functions answer `void`, which Prisma cannot read: use `$executeRaw`, not `$queryRaw`.
- Adding puts the status at the end of its group. Each change to the list numbers `sequence` anew from 0 in board order, so everything that sorts by `sequence` stays right.
- Deleting with posts, in one transaction: posts (archived ones too) go to `moveTo`, `revision` + 1, one `STATUS_CHANGED` entry per post by the person who deletes. An approval stays, because the group stays. `updatedAt` and `boardRank` are kept (raw `UPDATE`): `/posts` keeps its order, and on the board the cards are sorted in among the others. Default approvers of the status go with it.
- Renaming and recolouring is always allowed. Open rounds and the history keep the name they were written with.
- A new review step is asked from the next request on. Open rounds keep their steps.
- A refused change because of an open review names the number: "2 posts are in review. Wait for them, or end their reviews first."

- [ ] **Step 1: Write the failing test** `statuses.db.spec.ts`, built on `startApprovalTest`:
  1. add, rename, recolour, order; `GET /approval-settings` and the request proposal show the new step in its place
  2. Content Manager and Team Member may read but not change; Client gets 403
  3. each refusal of Task 1 through the API
  4. delete with 3 posts, one approved and one archived: all moved, history entries there, approval kept, `updatedAt` and `boardRank` unchanged
  5. a review step in an open round: delete and order refused; after "Edit" both work
  6. **race, 20 times:** delete a status with `moveTo` while a post is moved into it → never a 500, the post is in an existing status
  7. **race, 20 times:** delete the second review step while a request is sent → either the request holds both steps and deleting is refused, or the request answers "The review steps have changed"
  8. **race:** two people each delete one of the last two statuses of a group → one stays
  9. a status of another workspace → 404
- [ ] **Step 2:** Run → FAIL. Implement → PASS. Run cases 6–8 five times in a row.
- [ ] **Step 3:** Run `test:posts:db` and `test:approval:db`: still pass with the new lock.
- [ ] **Step 4:** Commit: `statuses: add, rename, order and delete, apart from changes to posts`

### Task 3: Skip a step, and override into a chosen status

**Files:**
- Modify in `backend/src/modules/approval/`: `approval.service.ts`, `approval.validation.ts`, `approval.controller.ts`, `approval.routes.ts`, `approvalView.ts`, `approval.db.spec.ts`

**Interfaces:**
- `approvalService.skip(viewer, workspaceId, postId, { revision, statusId, reason })`
- `ApprovalStep` gains `skipped: boolean`

Decisions:
- Only Owner and Admin, with a reason of 1–500 characters. The target must be a later step of the open round; steps in between are skipped with it. Leaving out the **last** step is an override, not a skip.
- The people of the target step are resolved again at this moment, as when a step starts normally. If nobody can be asked, it is refused: "Nobody can be asked in Client review. Choose Edit and ask someone else." The round stays as it was.
- Who was asked in the present step and has not answered gets "no longer needed" (the effect `CANCELLED` that exists). Whoever approved is not written to.
- History: `STEP_SKIPPED {stepName, to, reason}`, with all skipped names in `stepName`.
- `override` with `statusId` accepts only a Ready status of this workspace. Without it, everything stays as today.

- [ ] **Step 1: Write the failing tests** in `approval.db.spec.ts`, with a third review step: skip one; skip two; Content Manager → 403; back or to the same step → 400; target without people → 400 and unchanged; old revision → 409; the old email link answers 410 "This review step is finished"; one approval given, one open → only the open one is told; after a skip the last step still leads to Approved; skip and approve at the same moment → exactly one wins and step 2 is asked once; override into the second Ready status; override with a Preparing status → 400.
- [ ] **Step 2:** Run → FAIL. Implement → PASS. Run `test:approval`, `test:approval:db`.
- [ ] **Step 3:** Commit: `approval: skip a step with a reason, override into a chosen status`

### Task 4: The board API and the place of a card

**Files:**
- Create: `backend/src/modules/posts/board.service.ts`, `board.db.spec.ts`
- Modify: `posts.service.ts` (export `LIST_INCLUDE`, `toListItems`; rank in `createMany`, `writeContent`, `setArchived`), `postRecords.ts` (`topRank`), `approval/approval.service.ts` (`setStatus`), `posts.controller.ts`, `posts.routes.ts` (`/board` before `/:postId`), `posts.validation.ts`, `backend/package.json`

**Interfaces:**
- `topRank(tx, statusId): Promise<number>`; every place that changes a post's status uses it
- `boardService.place(viewer, workspaceId, postId, { statusId, belowId })`

Decisions:
- One request loads the whole board: `total` and the first `perColumn` cards of each status, by `boardRank` from high to low, then by id. `perColumn` is 30 by default and at most 300. "Show more" asks for 30 more. There is no page mark, so a refresh always gives the same cards as before plus what changed.
- `waiting=true` shows only posts from `postsWaitingFor`.
- **Placing a card** is its own small call, sent after the move when a card also changes its column. If it fails, the card stands on top of the new column and nothing is wrong. It locks the post, checks that it is still in `statusId` and that `belowId` is in the same column, and writes only `boardRank` (raw `UPDATE`). If either has moved: 409, and the board loads again.
- The server looks up the real next card below `belowId`. So a place chosen in a filtered or half-loaded column is right in the full one too: directly below the card that was above it on the screen.
- **No number fits:** the transaction ends without a change. A second one takes the exclusive status lock, numbers the column anew in the same order with gaps of 1,000, and the first is tried once more. It never does this while holding only the shared lock; two people could then wait for each other forever.
- Several posts made at once (import) keep the order of the file, the first on top.
- Archived posts are not on the board. A post that comes back from the archive goes to the top. Columns are always all there, empty ones too.
- `drops` is computed with `dropCode` from the open round's steps, `approvedVersionId`, `canEditPost` and the approval rules.
- Approvals and comments of all cards are read together, as in the list. The number of queries does not grow with the number of cards.

- [ ] **Step 1: Write the failing test** `board.db.spec.ts`:
  1. columns in board order, totals, newest on top, `perColumn`, each filter alone and all together
  2. Client → 403; another workspace → 403
  3. **the promise of this step:** for every state of a card (Preparing, step 1, step 2, Ready approved, Ready not approved) × every status × Owner, author, other Team Member × approval on and off: read `drops`. An action → its API call succeeds and the post is where the table says. A refusal → `PATCH`, `edit`, `skip` and `override` with this status all fail, and the post is unchanged
  4. after every call of case 3: in Review if and only if a round is open; when approval is required, nothing entered Ready without `approvedVersionId`
  5. **places:** to the top, middle and bottom; into another column between two cards; in a filtered column; with only 30 of 40 cards loaded. The order is right for another person too; `revision`, `updatedAt` and the history are unchanged by sorting
  6. arriving on top: new post, moved without a place, approved, changes requested, back from the archive. Saving text leaves the card where it is
  7. a Team Member sorts a card of someone else in its column → works; Client → 403; `belowId` in another column, archived or of another workspace → refused, nothing changed
  8. 100 cards one after another into the same place: the order is right each time, and the column was numbered anew at least once
  9. **race, 20 times:** two people place two cards below the same card, a third moves that card away → no 500, no card lost, everyone sees one order
- [ ] **Step 2:** Run → FAIL. Implement → PASS. Case 9 five times in a row. The file should need less than a minute; run the two halves of case 3 side by side in two workspaces.
- [ ] **Step 3:** Measure once with 1,000 posts made by the test: the answer takes less than 500 ms on this computer. If not, find the slow query before going on.
- [ ] **Step 4:** Run `test:posts:db`, `test:approval:db`: still pass.
- [ ] **Step 5:** Commit: `board: every card with what may be done with it, and its place`

### Task 5: A move does not disturb the writer

**Files:**
- Modify: `frontend/lib/posts/saveQueue.ts`, `saveQueue.spec.ts`, `frontend/components/posts/usePostEditor.ts`, `frontend/lib/posts/approvalText.ts` + spec, `frontend/services/postsService.ts`, `frontend/components/posts/approval/ApprovalPanel.tsx`, `PostHistory.tsx`

Why: every move raises `revision`. Today a writer who is typing while someone moves the card gets the window "This post was changed in the meantime", with their own older text as "Theirs". With a board this would happen daily.

Decisions:
- `createSaveQueue` gets the option `onlyMoved(server): boolean`. On a 409, when the server's content is still what this editor last knew, the post is not locked, and the change being sent holds no `statusId`: take over the new revision and status, and send the same change again without a question.
- In every other case the window appears as today. If the post went to review meanwhile, it is locked, and the window says so.
- The Approval panel shows "Skipped" for such a step. The history says: "skipped In review and asked Client review: Client is in a hurry".

- [ ] **Step 1: Write the failing tests** in `saveQueue.spec.ts`: moved only → saved, no conflict state, text kept; moved and text changed → conflict; moved into review → conflict; moved while this person also chose a status → conflict; moved twice in a row → saved. `approvalText.spec.ts`: the new sentence. Run `npm test` → FAIL. Implement → PASS.
- [ ] **Step 2:** Type check, lint of the changed files, build → no new errors.
- [ ] **Step 3:** Commit: `posts: a moved card does not interrupt the writer`

### Task 6: The board

**Files:**
- Create: `frontend/app/(dashboard)/board/page.tsx`; in `frontend/components/posts/board/`: `Board.tsx`, `BoardColumn.tsx`, `BoardCard.tsx`, `BoardFilters.tsx`, `useBoard.ts`, `useBoardMove.tsx`; `frontend/lib/posts/boardText.ts`, `boardText.spec.ts`, `boardPlace.ts`, `boardPlace.spec.ts`
- Modify: `frontend/services/postsService.ts`, `frontend/components/Sidebar/sampleData.tsx` ("Board" after "Posts"), `frontend/package.json` (`test`)

**Interfaces:**
- `useBoard(workspaceId, filters)` → `{board, error, refresh, showMore, hold}`; while `hold(true)` nothing is refreshed
- `useBoardMove({workspaceId, refresh, hold})` → `{move(card, status, belowId), dialogs}`; the one place that turns a `DropCode` into a call. The card's own status means sorting. Drag and menu both use it
- `dropText(code, status, card): string`: the sentence for a refusal or a question
- `placeAt(cardBoxes, pointerY): belowId | null`, pure: above or below the middle of a card
- Reused as they are: `RequestApprovalDialog`, `TextDialog`, `ApprovalBadge`, `StatusDot`, `OptionSelect`

```
Board                         [All authors ▾] [All profiles ▾] [○ Waiting for me]
┌ ● Draft  12 ─────┐ ┌ ● In review  3 ──┐ ┌ ● Client review 1 ┐ ┌ ● Approved  4 ───┐
│ ┌──────────────┐ │ │ ┌──────────────┐ │ │                   │ │                  │
│ │ Three things…│ │ │ │ Spring offer │ │ │                   │ │                  │
│ │ [picture]    │ │ │ │ 1 of 2 · due │ │ │                   │ │                  │
│ │ Theo  💬 2  ⋯│ │ │ │ Mona  💬 1  ⋯│ │ │                   │ │                  │
│ └──────────────┘ │ │ └──────────────┘ │ │                   │ │                  │
│  Show more       │ │                  │ │                   │ │                  │
```

Decisions:
- **Card:** up to three lines of text, picture, writer, profile, approval badge, comments, "Waits for you" when it does. A click or Enter opens the post; approving happens there, where the whole post can be read.
- **While dragging:** columns that accept the card are marked and say what happens ("Request approval", "Skip to here…"). The others are dimmed and show the reason in one line, for example "Needs approval first".
- **Sorting:** a line between the cards shows where the card will land, in its own column and in every column that accepts it. Long columns scroll when the card is held near their end. Dropping a card where it was does nothing.
- With `REQUEST`, `EDIT`, `SKIP` and `OVERRIDE` the chosen place is kept while the dialog is open and used after the server's answer. If the card lands in another column than the one it was dropped on (a request always starts at the first step), it goes to the top there.
- **Menu of the card** (for keyboard and phone): Open; "Move to" with all statuses, refused ones disabled with their reason; "Move up", "Move down", "To the top"; Archive. For Team Members, cards of others have no "Move to": they can be sorted in their column only.
- `MOVE` and sorting show the card in its new place at once. If the server refuses, it goes back and the sentence appears. A 409 loads the board again and says "This post was changed in the meantime." The other actions move the card only after the server's answer.
- After each action the board is loaded again and "Waiting for me" in the sidebar is told (`announceApprovalChange`).
- **Refresh:** every 30 seconds while the window is visible, and when it gets the focus. Not while a card is dragged, a dialog or menu is open, or a move is on its way. Each request has a number; an answer that is not the newest is thrown away.
- Filters stand in the address, so the browser's Back works and a link can be shared.
- Beyond 300 cards the column says "See all in Posts" with the filter set.
- **Phone:** columns scroll sideways, one at a time; the menu replaces dragging.
- Empty workspace: "No posts yet" with "Write post". Empty column: only its name. Clients see "The board is for the team" with a link to "Waiting for me".
- A move is announced to screen readers ("Moved to Approved"). After the menu, the focus stays on the card.

- [ ] **Step 1: Write the failing tests.** `boardText.spec.ts`: a sentence for every `DropCode`, the question for `EDIT` in review, approved, and none for a Ready post without approval. `boardPlace.spec.ts`: empty column, above the first, between, below the last, the dragged card itself left out. Run → FAIL. Implement → PASS.
- [ ] **Step 2:** Build the components. Type check, lint, build → no new errors.
- [ ] **Step 3: In the browser** (script with Playwright, own backend, Mailpit): each action once by drag and once by menu; cancel each dialog → the card is where it was; sort in a column, reload → same order; drop between two cards of another column → it stands there, also in a second window; sort with a filter on; a column with 40 cards scrolls while dragging; the three sorting entries of the menu by keyboard; refused column → card back, sentence shown; server stopped during a move → card back; two windows, move in one → the other follows; typing in the editor while another person moves the card → text saved, no window; keyboard only; 375 px; dark mode; 12 statuses with long names; Safari's engine (webkit) and Firefox for dragging.
- [ ] **Step 4:** Commit: `board: columns, cards, dragging and the card menu`

### Task 7: Settings page "Board & Statuses"

**Files:**
- Create: `frontend/app/settings/workspace/statuses/page.tsx`, `frontend/components/settings/statuses/StatusesPage.tsx`, `StatusRow.tsx`, `DeleteStatusDialog.tsx`, `frontend/services/statusesService.ts`
- Modify: `settingsNavConfig.ts` ("Board & Columns" → "Board & Statuses", `workspace/statuses`), `SettingsSubNav.tsx` (icon)

```
Being written      New posts, and posts that come back, start in the first one.
  ● Draft                      12 posts        [↑][↓] [✎] [🗑]
  ● Design needed               0 posts        [↑][↓] [✎] [🗑]      [+ Add status]
Review             Each status is a step. They follow each other in this order.
  ● In review                   3 posts        …
Ready              Approved posts go to the first one.
Published          Only posts that are on LinkedIn.
```

Decisions:
- Each change is saved at once. Name and colour are changed in a small dialog with ten colours; ordering uses the two arrow buttons.
- Delete: without posts a short question; with posts the dialog asks which status of the group takes them, and says how many. For a review step it adds: "Its default approvers are deleted too."
- What the server would refuse is disabled, with the reason as a visible line, not only on hover: the last one of a group; "2 posts are in review" for order and delete in Review.
- After adding a review step: "Choose who approves in this step" with a link to the Approvals page.
- With 12 statuses, "Add status" is disabled: "12 is the most a workspace can have."
- Content Manager and Team Member see the page read-only; clients get "You cannot see this page", as on Approvals.

- [ ] **Step 1:** Implement. **Step 2:** Type check, lint, build → no new errors.
- [ ] **Step 3: In the browser:** add "Client review", give it a default approver, order it, rename it, delete a status with posts, try to delete a step in use, same name twice, Content Manager, phone width.
- [ ] **Step 4:** Commit: `settings: own statuses and review steps`

### Task 8: Final check

- [ ] **Step 1:** Run `test:safety`, `test:safety:db`, `test:posts`, `test:posts:db`, `test:approval`, `test:approval:db`, `test:board`, `test:board:db`, `test:models`, both builds, `npm test` in `frontend/`. Independent ones side by side. All succeed.
- [ ] **Step 2: The design's "done when", in the browser, without scripts for the data.** Approval required. Add "Client review" in settings with an outside address as approver. Write a post → drag it to Review → the dialog shows both steps → approve in the app → the card moves to "Client review" → approve from Mailpit in a private window → the card is in Approved. Drag it back → asks, then Draft.
- [ ] **Step 3:** With approval off: Draft → Approved → Draft by dragging, without questions, each time between two other cards. Reload: every card is where it was put.
- [ ] **Step 4:** Remove the test data this work made. Commit fixes. Report what was not tested.

## Left for step 4 (calendar and publishing)

They belong to the board in the design, but nothing can create these states before step 4, so they could not be tried for real: failed posts in red on top of their column, the scheduled date on the card, "last 30 days" for Published. The Published column is there and stays empty until then.

## Calls made in this plan

1. **The browser's own dragging instead of a library.** The design wants a menu for keyboard and phone anyway, so a library would only add touch dragging.
2. **Newest on top, and everyone can sort by hand** (owner, 2026-12-26). "Newest" means the card that came into the column last, not the one edited last: otherwise every saved word would undo the sorting.
3. **Approving happens in the post, not on the card** (confirmed by the owner, 2026-12-26). A card shows three lines; the click leads to the whole post with the two buttons.
4. Dropping a draft on "Client review" starts at the first step all the same; the dialog says so.
5. An owner or admin who drags from review to Ready approves without review, with a reason. This ends the open round.
6. Skipping exists only on the board and in its menu, not in the editor.
7. A status can be renamed during a review. Open reviews keep the old name until they end.
8. The order is shared by the whole team, and every writer may change it, also for cards of others. A private order for each person would show a different board to everyone.
9. If "Ideas" is ordered before "Draft", new and returned posts start in "Ideas". The settings page says so.
