# Step 2: Approval — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A writer sends a post through one or more review steps. Members approve in the app or by email, people without an account by email only. What was approved cannot change without a new approval.

**Architecture:** An approval request is a *round*. It points to one stored version of the post and holds the approvers of every review step. Pure functions decide who is asked, when a step is done and which moves are allowed. One service, `approval.service.ts`, changes rounds, always after locking the post's row. Emails and notifications go out after the database has saved, never inside the transaction. The email page uses its own small public API, which knows only the link.

**Tech Stack:** as in step 1: Express 4, TypeScript 5.3, Prisma 6, Postgres 16, zod 3; Next 16, React 19, Redux Toolkit, shadcn/ui on Base UI. Backend tests are `*.spec.ts` with `node:assert/strict`; database tests use `backend/src/shared/testing/localDb.ts` and read mail from Mailpit.

**Spec:** `docs/superpowers/specs/2026-12-26-naplinc-main-app-design.md`, sections 5.2, 5.4, 6, 8.4, 9 and 10.

**Done when:** a post passes two review steps, one with a role and one with an outside email; editing it afterwards needs approval again.

## Global Constraints

- No new npm packages. No test and no step in this plan calls OpenAI or LinkedIn. Mail goes only to Mailpit.
- Rules look at a status's **group**, never at its name. The backend decides; the frontend shows what the server allows (`moves`, `locked`, `approval.actions`).
- **Lock order:** every transaction that changes a round or a post's status locks the post's row first (`SELECT id FROM posts WHERE id = … FOR UPDATE`), then reads. Every status change raises `revision`, so an old editor window gets a 409.
- A review link's token appears in no log, no database column and no API address. It is sent in the header `x-review-token`; only its SHA-256 hash is stored.
- Every name, note, comment or post text in an email goes through `escapeHtml`; line breaks are removed from subjects.
- Refusals as in step 1: `401`, `403 {"error":"Forbidden"}`, `404`, `400 {"error": "<sentence>"}`, `409`. New: `410` for a review link that has ended, `429` for too many requests.
- Not shown yet: board, "Board & Statuses", skipping a step (step 3); Schedule and Post now (step 4).
- Work on branch `main-app/step-2-approval`, started from `main` (52c83b3 or later). `npm run build` must pass in `backend/` and `frontend/` after every task.
- Schema through `npx prisma generate` and `npx prisma db push`, as today; only new tables, columns and enum values.

## Review Focus

1. The last two approvers click at the same moment: the step ends exactly once, and the next step's emails go out once → Task 4.
2. A mail program opens every link in the email: nothing is approved → Task 6.
3. A client reads comments that the team wrote in the internal step: never, neither by email link nor in the app → Tasks 3, 6.
4. The writer still has unsaved text when requesting approval: reviewers get the text on the screen, or the request is refused → Tasks 4, 8.
5. An approver leaves the workspace during a round: their link and their account stop counting, and the writer sees why the post waits → Tasks 4, 8.
6. An email cannot be delivered to the mail server: the writer sees it and can send it again → Task 5.

## How it works

```
Preparing ──request──▶ Review step 1 ──all approved──▶ Review step 2 ──all approved──▶ first Ready status
    ▲                        │                               │                              │
    └── request changes ─────┴───────────────────────────────┘                              │
    └── "Edit" (writer; cancels the round) ◀─────────────────────────────────────────────────┘
        Owner or Admin: "Approve without review" with a reason ──▶ first Ready status
```

| Situation | Content can be changed | Status choice (`PATCH`) |
|---|---|---|
| Preparing | yes | other Preparing statuses; Ready only if approval is not required |
| Review | no; "Edit" ends the round | none |
| Ready, approval required | no; "Edit" returns it to Preparing | other Ready statuses |
| Ready, approval not required | yes; a given approval is then gone, the status stays | Preparing and Ready |
| Published, archived | no | none |

## Data model (Task 1 adds all of it)

```prisma
enum ApproverKind        { MEMBER ROLE EMAIL }
enum ApprovalRoundState  { OPEN APPROVED CHANGES_REQUESTED CANCELLED }
enum ReviewDecision      { APPROVED CHANGES_REQUESTED }
enum ReviewChannel       { APP LINK }
enum ReviewMailState     { PENDING SENT FAILED }
// PostEventType gains:    APPROVAL_REQUESTED STEP_APPROVED CHANGES_REQUESTED APPROVAL_CANCELLED APPROVED_WITHOUT_REVIEW
// NotificationType gains: APPROVAL_REQUESTED APPROVAL_REMINDER APPROVAL_CANCELLED POST_APPROVED CHANGES_REQUESTED
```

| Model | Fields besides `id`, `createdAt` |
|---|---|
| `ApprovalSettings` | workspaceId **unique**, required (false), writerMayChange (true), defaultDeadlineDays Int?; a missing row means these defaults |
| `StatusApprover` | statusId, kind, userId?, role?, email?, sequence; the default approvers of a review status |
| `ApprovalRound` | postId, versionId, requestedById?, state (OPEN), currentStep (0), note?, dueAt?, dayBeforeSentAt?, dueSentAt?, endedAt?; index (postId, createdAt), index (state, dueAt) |
| `RoundApprover` | roundId, step, statusId? (`SetNull`), stepName, kind, userId?, role?, email?, sequence; index (roundId, step) |
| `RoundReviewer` | roundId, step, userId?, email, name, role?, decision?, channel?, decidedAt?, commentId?, mailState (PENDING), mailedAt?; unique (roundId, step, email), index (userId, decision) |
| `ReviewLink` | reviewerId, tokenHash **unique**, expiresAt |
| `Post` gains | approvedVersionId? (`SetNull`) |
| `PostComment` gains | roundId?, step?, linkEmail? |

*Approver* is the rule ("someone with the role Client"); *reviewer* is a person who was asked. Reviewers are created when their step starts, so a later step asks whoever has the role by then. Deleting a post or workspace deletes its rounds. Deleting a user empties `requestedById` and `userId`, and removes them from the default approvers.

## API

Under `/api/workspaces/:workspaceId`:

| Route | Body → answer |
|---|---|
| `GET /approval-settings` | → `{settings: ApprovalSettingsDto}`; needs `posts.create` |
| `PUT /approval-settings` | the whole `ApprovalSettingsDto` → `{settings}`; needs `workspace.manage` |
| `GET /posts/waiting` | → `{items: PostListItem[], count}`: open steps in which this person is still needed |
| `GET /posts/:postId/approval/proposal` | → `{proposal}`: steps with default approvers, people to choose from, suggested deadline |
| `POST /posts/:postId/approval/request` | `{revision, steps: {statusId, approvers: ApproverInput[]}[], note?, dueAt?}` → 201 `{post}` or 409 |
| `POST /posts/:postId/approval/decision` | `{roundId, step, decision: 'APPROVED' \| 'CHANGES_REQUESTED', comment?}` → `{post}` |
| `POST /posts/:postId/approval/edit` | `{revision, statusId?}` → `{post}`; ends the round or the approval |
| `POST /posts/:postId/approval/override` | `{revision, reason}` → `{post}` |
| `POST /posts/:postId/approval/reviewers/:reviewerId/remind` | → `{post}`; sends the email again |

Public, no login, token in the header `x-review-token`:

| Route | Body → answer |
|---|---|
| `GET /api/review` | → `{review: ReviewPageDto}`; changes nothing |
| `POST /api/review/decision` | `{decision, comment?}` → `{review}` |
| `POST /api/review/comments` | `{text}` → 201 `{review}` |

`PostDetail` gains:

```ts
moves: string[];                                  // status ids that PATCH accepts now
locked: 'REVIEW' | 'APPROVED' | null;             // why the content cannot be changed
approval: {
  required: boolean;
  state: 'NONE' | 'IN_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED' | 'APPROVED_WITHOUT_REVIEW';
  round: {
    id: string; currentStep: number; note: string | null; dueAt: string | null; overdue: boolean;
    requestedBy: PostPerson | null; createdAt: string;
    steps: { name: string; approved: number; total: number; approvers: string[]; reviewers: ReviewerDto[] }[];
    /** Set when the last round ended with "request changes". */
    changes: { by: string; comment: string; at: string } | null;
  } | null;
  mine: { roundId: string; step: number; decision: 'APPROVED' | 'CHANGES_REQUESTED' | null; needed: boolean } | null;
  actions: { request: boolean; edit: boolean; override: boolean; remind: boolean };
};
type ReviewerDto = { id: string; name: string; email: string; decision: string | null; decidedAt: string | null;
  mail: 'PENDING' | 'SENT' | 'FAILED'; gone: boolean };   // gone: no longer in the workspace, or lost the role
```

`PostListItem` gains `approval: { state, approved, total, stepName, overdue } | null`. `canEdit` keeps its meaning from step 1 (this person's right); the editor is read-only when `!canEdit || locked`.

---

### Task 1: Model, permissions and rules

**Files:**
- Modify: `backend/prisma/schema.prisma`, `backend/src/modules/workspaces/permissions.ts`, `permissions.spec.ts`, `backend/src/modules/posts/postRules.ts`, `postRules.spec.ts`, `posts.service.ts` (new arguments of `moveProblem` only), `backend/package.json`
- Create in `backend/src/modules/approval/`: `approvalRules.ts`, `approvalRules.spec.ts`

**Interfaces:**
- Produces in `permissions.ts`: `'posts.read'` for all five roles (Task 3 limits clients to their posts), `'posts.readAll'` (Owner, Admin, Content Manager, Team Member), `'approval.override'` (Owner, Admin)
- Produces in `postRules.ts`:
  - `readyProblem(content: PostContent): string | null`: the empty and 3,000-character checks, taken out of `moveProblem`
  - `moveProblem(from, to, content, approvalRequired: boolean): string | null`
  - `contentLock(group: PostStatusGroup, approvalRequired: boolean): 'REVIEW' | 'APPROVED' | null`
- Produces in `approvalRules.ts`:

```ts
export type ApproverInput =
  | { kind: 'MEMBER'; userId: string }
  | { kind: 'ROLE'; role: WorkspaceMemberRole }
  | { kind: 'EMAIL'; email: string };
export type Member = { userId: string; email: string; name: string; role: WorkspaceMemberRole };   // active only
export type AskedPerson = { userId: string | null; email: string; name: string; role: WorkspaceMemberRole | null };
export type Reviewer = AskedPerson & { decision: 'APPROVED' | 'CHANGES_REQUESTED' | null };

export const APPROVERS_MAX = 10;
export const LINK_DAYS = 14;
export const DEADLINE_MAX_DAYS = 90;

/** Who is asked. The author is left out; `missing` are approvers that no active person fits. */
export function resolveApprovers(inputs: ApproverInput[], members: Member[], author: Member | null):
  { approvers: ApproverInput[]; people: AskedPerson[]; missing: ApproverInput[] };
export function satisfies(approver: ApproverInput, reviewer: AskedPerson): boolean;
export function stepProgress(approvers: ApproverInput[], reviewers: Reviewer[]): { approved: number; total: number; done: boolean };
/** Whether this person's answer still matters: a role is finished as soon as one person approved for it. */
export function isNeeded(reviewer: Reviewer, approvers: ApproverInput[], reviewers: Reviewer[]): boolean;
export function dueReminder(
  round: { createdAt: Date; dueAt: Date | null; dayBeforeSentAt: Date | null; dueSentAt: Date | null }, now: Date
): 'DAY_BEFORE' | 'DUE' | null;
```

- Scripts `test:approval` (pure) and `test:approval:db`

Decisions:
- An address that belongs to an active member becomes `MEMBER`. Addresses are compared trimmed and in lower case. Doubles are removed. One person who is named and also has an asked role is asked once, and counts for both.
- A step with no approvers is never done. `stepProgress([], …).done` is `false`.
- No day-before reminder when the request was made less than a day before the deadline, or when the deadline has already passed.

- [ ] **Step 1: Write the failing tests.** In `permissions.spec.ts` change `posts.read` and add the two rows. In `postRules.spec.ts` replace the `REVIEW` loop:

```ts
const hi = content('Hi');
assert.equal(moveProblem('PREPARING', 'READY', hi, false), null);
assert.match(moveProblem('PREPARING', 'READY', hi, true)!, /needs approval/);
assert.match(moveProblem('PREPARING', 'READY', content(''), false)!, /empty/);
assert.equal(moveProblem('PREPARING', 'PREPARING', content(''), true), null);
assert.equal(moveProblem('READY', 'READY', hi, true), null);
assert.equal(moveProblem('READY', 'PREPARING', hi, false), null);
assert.match(moveProblem('READY', 'PREPARING', hi, true)!, /Edit/);
for (const required of [true, false]) {
  assert.match(moveProblem('PREPARING', 'REVIEW', hi, required)!, /Request approval/);
  for (const to of ['PREPARING', 'REVIEW', 'READY'] as const) assert.match(moveProblem('REVIEW', to, hi, required)!, /in review/);
  assert.ok(moveProblem('READY', 'PUBLISHED', hi, required));
  assert.ok(moveProblem('PUBLISHED', 'PREPARING', hi, required));
}
assert.equal(contentLock('PREPARING', true), null);
assert.equal(contentLock('REVIEW', false), 'REVIEW');
assert.equal(contentLock('READY', true), 'APPROVED');
assert.equal(contentLock('READY', false), null);
```

`approvalRules.spec.ts`:

```ts
const member = (userId: string, role: Member['role']): Member => ({ userId, role, email: `${userId}@x.test`, name: userId });
const [ann, bob, cem, dia] = [member('ann', 'TEAM_MEMBER'), member('bob', 'CONTENT_MANAGER'), member('cem', 'CLIENT'), member('dia', 'CLIENT')];
const members = [ann, bob, cem, dia];
const role = (r: Member['role']): ApproverInput => ({ kind: 'ROLE', role: r });
const named = (userId: string): ApproverInput => ({ kind: 'MEMBER', userId });
const mail = (email: string): ApproverInput => ({ kind: 'EMAIL', email });
const asked = (inputs: ApproverInput[], author: Member | null = ann) => resolveApprovers(inputs, members, author);
const ids = (r: ReturnType<typeof asked>) => r.people.map((p) => p.userId ?? p.email);

// Who is asked
assert.deepEqual(ids(asked([role('CLIENT')])), ['cem', 'dia']);
assert.deepEqual(ids(asked([role('CLIENT'), named('cem')])), ['cem', 'dia']);
assert.deepEqual(ids(asked([mail(' Eva@Out.test '), mail('eva@out.test')])), ['eva@out.test']);
assert.deepEqual(asked([mail('BOB@x.test')]).approvers, [named('bob')]);
// The author never counts, whichever way they are chosen
for (const input of [named('ann'), role('TEAM_MEMBER'), mail('ANN@x.test')]) {
  assert.deepEqual(asked([input]), { approvers: [], people: [], missing: [] });
}
assert.deepEqual(asked([named('gone'), role('ADMIN')]).missing, [named('gone'), role('ADMIN')]);

// When a step is done
const answer = (m: Member, decision: Reviewer['decision']): Reviewer => ({ ...m, decision });
const both = [role('CLIENT'), named('bob')];
assert.deepEqual(stepProgress(both, [answer(cem, null), answer(dia, 'APPROVED'), answer(bob, null)]), { approved: 1, total: 2, done: false });
assert.equal(stepProgress(both, [answer(cem, null), answer(dia, 'APPROVED'), answer(bob, 'APPROVED')]).done, true);
assert.equal(stepProgress([role('CLIENT'), named('cem')], [answer(cem, null), answer(dia, 'APPROVED')]).done, false);
assert.equal(stepProgress([], []).done, false);
// An outside address is not satisfied by a member, and the other way round
const eva: Reviewer = { userId: null, email: 'eva@out.test', name: 'eva', role: null, decision: 'APPROVED' };
assert.equal(satisfies(mail('eva@out.test'), eva), true);
assert.equal(satisfies(role('CLIENT'), eva), false);

// Who is still needed
const waiting = [answer(cem, null), answer(dia, 'APPROVED'), answer(bob, null)];
assert.equal(isNeeded(waiting[0], both, waiting), false);
assert.equal(isNeeded(waiting[1], both, waiting), false);
assert.equal(isNeeded(waiting[2], both, waiting), true);

// Reminders
const at = (iso: string) => new Date(iso);
const round = { createdAt: at('2027-01-01T09:00:00Z'), dueAt: at('2027-01-05T09:00:00Z'), dayBeforeSentAt: null, dueSentAt: null };
assert.equal(dueReminder(round, at('2027-01-04T08:59:00Z')), null);
assert.equal(dueReminder(round, at('2027-01-04T09:00:00Z')), 'DAY_BEFORE');
assert.equal(dueReminder({ ...round, dayBeforeSentAt: at('2027-01-04T09:00:00Z') }, at('2027-01-05T08:00:00Z')), null);
assert.equal(dueReminder(round, at('2027-01-05T09:00:00Z')), 'DUE');
assert.equal(dueReminder({ ...round, dueSentAt: at('2027-01-05T09:00:00Z') }, at('2027-01-06T09:00:00Z')), null);
assert.equal(dueReminder({ ...round, createdAt: at('2027-01-04T12:00:00Z') }, at('2027-01-04T13:00:00Z')), null);
assert.equal(dueReminder({ ...round, dueAt: null }, at('2027-01-05T09:00:00Z')), null);
```

- [ ] **Step 2:** Run `npm run test:approval`, `test:posts`, `test:safety` → FAIL.
- [ ] **Step 3:** Add the schema, permissions and rules. `posts.service.ts` passes `false` for now; until Task 3 the posts router asks for `posts.readAll`, so clients see nothing yet.
- [ ] **Step 4:** Run `npx prisma generate`, `npx prisma db push`, all `test:posts*`, `test:safety*`, `test:approval`, `npm run build` → PASS; the push reports no data loss.
- [ ] **Step 5:** Commit: `approval: data model, permissions and rules`

### Task 2: Approval settings

**Files:**
- Create in `backend/src/modules/approval/`: `approvalSettings.service.ts`, `approval.validation.ts`, `approval.controller.ts`, `approvalSettings.routes.ts`, `approvalSettings.db.spec.ts`
- Modify: `workspaces.routes.ts` (mount `/:workspaceId/approval-settings`)

**Interfaces:**
- Consumes: `postsService.ensureStatuses`, `requireAction`, `HttpError`, `handle`
- Produces:
  - `type ApprovalSettingsDto = { required: boolean; writerMayChange: boolean; defaultDeadlineDays: number | null; steps: { statusId: string; name: string; color: string; approvers: (ApproverInput & { label: string; gone: boolean })[] }[] }`
  - `approvalSettingsService.get(workspaceId)`, `.save(workspaceId, input)`
  - `readApprovalRules(tx, workspaceId): Promise<{ required: boolean; writerMayChange: boolean }>`, used by posts and rounds
  - `activeMembers(tx, workspaceId): Promise<Member[]>`
  - zod `approverSchema`, shared with the request

Decisions: `steps` are the review statuses in order. Saving sends all of them and replaces the approvers in one transaction; a status that is missing or not in the group Review gives 400. A step may have no default approver: the writer then picks. At most 10 per step; `defaultDeadlineDays` 1–90 or `null`. Named members must be active when saving. A default approver who later leaves stays in the list with `gone: true`, so the owner sees it. Any role may be chosen, with the number of people it asks. Changing settings never touches open rounds.

- [ ] **Step 1: Write the failing test:** a new workspace → `required: false`, `writerMayChange: true`, one step "In review" without approvers; Admin saves a role, a member and an address → read back in the same order; the address of a member → stored as `MEMBER`; 11 approvers, 0 or 91 days, a Ready status, a member of another workspace, a broken address → 400 and nothing changed; Content Manager and Team Member read 200, save 403; Client 403 for both; deactivate the member → `gone: true`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run `test:approval:db`, build → PASS.
- [ ] **Step 5:** Commit: `approval: settings and default approvers`

### Task 3: What a client may see

**Files:**
- Create: `backend/src/modules/posts/postVisibility.ts`
- Modify: `posts.routes.ts`, `posts.service.ts`, `postComments.service.ts`, `posts.controller.ts`, `posts.db.spec.ts`, `notifications.db.spec.ts`

**Interfaces:**
- Produces:
  - `visiblePosts(viewer: PostViewer): Prisma.PostWhereInput`: `{}` for all but clients; for a client, posts with a `RoundReviewer` of theirs, or whose profile they connected
  - `visibleComments(viewer: PostViewer, postId: string): Promise<Prisma.PostCommentWhereInput>`
  - `listVersions`, `listEvents`, `options`, `listComments` take the viewer first

Decisions:
- **Every** place that loads a post for reading adds `visiblePosts(viewer)`; a hidden post answers 404, as if it did not exist.
- Versions, history and the quality routes need `posts.readAll`. For a client, `options` returns the statuses with empty `authors` and `profiles`; `PostDetail` has no quality score, plan item, AI issues or conversation; `approval.round` holds only the step they were asked in, without other people's addresses.
- **Comments carry their step.** A comment made while a round is open gets its `roundId` and `step`; a reply takes over those of the first comment. A client sees comments of the steps they were asked in, and threads they started. So notes from the internal step never reach a client.
- A client may comment only while a step in which they were asked is open. Everyone else comments as in step 1.

- [ ] **Step 1: Write the failing tests** (rounds inserted with Prisma):

| # | Action | Expected |
|---|---|---|
| 1 | Client lists posts; none was sent to them | 200, empty (was 403 in step 1) |
| 2 | Client opens a post not sent to them, its comments, versions, events | 404, 404, 403, 403 |
| 3 | Client is a reviewer of a post in step 2 | it is listed; the detail has no `planItem`, `qualityReview`, `generationRunId` |
| 4 | comments exist from before the round, from step 1 and from step 2 | the client sees only those of step 2; the author sees all |
| 5 | a team member replies to the client's comment after the round | the client sees the reply |
| 6 | Client comments during step 2, then after the round | 201; 403 |
| 7 | Client saves, archives, creates, uploads | 403 each |
| 8 | the post's profile was connected by the client | listed and opened, comments empty |

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. `grep -n "prisma.post\.\|tx.post\." src/modules/posts` and check every read against this rule.
- [ ] **Step 4:** Run all `test:posts*`, `test:safety*`, `test:approval*`, build → PASS.
- [ ] **Step 5:** Commit: `posts: clients see what was sent to them`

### Task 4: Rounds: request, decide, edit, override

**Files:**
- Create in `backend/src/modules/approval/`: `approval.service.ts`, `approvalView.ts`, `approval.routes.ts`, `approval.db.spec.ts`
- Modify: `posts.service.ts`, `posts.routes.ts` (mount `/:postId/approval`), `approval.controller.ts`, `approval.validation.ts`

**Interfaces:**
- Consumes: Tasks 1–3
- Produces:
  - `approvalService.proposal(viewer, workspaceId, postId)`: `{ mayChange, steps: { statusId, name, approvers, missing }[], members: { userId, name, role }[], roles: { role, people: number }[], dueAt: string | null }`
  - `approvalService.request | decide | edit | override | waiting`
  - `type ReviewActor = { kind: 'APP'; viewer: PostViewer } | { kind: 'LINK'; reviewerId: string }`: `decide` serves both ways
  - `type ApprovalEffect = { type: 'ASKED' | 'CANCELLED'; reviewerIds: string[] } | { type: 'APPROVED' | 'CHANGES_REQUESTED'; roundId: string }`, returned by the transaction and run after it by `runEffects(effects)`; empty until Task 5
  - `endOpenRound(tx, post, actorId): Promise<ApprovalEffect[]>`, also used by archiving
  - `readApproval(viewer, postId)` and `approvalOfList(postIds)` in `approvalView.ts`, used by `readDetail` and `list`

Decisions:
- **Request:** by those who may edit the post; from Preparing, or from Ready while the post has no approval. Checks the revision, `readyProblem`, and that `steps` holds every review status exactly once. Stores a version with reason `APPROVAL` and binds the round to it. The post goes to the first review status.
- A submitted approver who no longer fits (`missing`) → 400 naming them. Nobody left in a step → 400 "Choose an approver for Client review." When `writerMayChange` is off, the server takes the defaults for everyone except Owner and Admin, and accepts the writer's choice only for a step where nobody is left.
- Note up to 1,000 characters. Deadline in the future, at most 90 days away.
- **Decide:** the round must be open and at this `step`, otherwise 409 with the present post. The reviewer must still be an active member; if they were asked only through a role, they must still have it. An outside address has no such check. "Request changes" needs a comment (1–2,000 characters), stored as a comment of this step. The same answer sent twice changes nothing and answers 200; a different second answer → 400. After a role was answered by one person, the others may still request changes while the step is open.
- **Step done:** next step's people are worked out now. If nobody fits any approver there, the round ends as Cancelled with the reason in the history, the post returns to Preparing and the writer is told. It never continues without approval.
- **Last step done:** `approvedVersionId` = the round's version; the post goes to the first Ready status.
- **Edit:** from Review or Ready; `statusId` must be a Preparing status, default the first. Ends an open round as Cancelled, empties `approvedVersionId`.
- **Override:** Owner and Admin, reason 1–500 characters, from Preparing, Review or an unapproved Ready post. Stores an `APPROVAL` version, ends an open round, sets `approvedVersionId`, event `APPROVED_WITHOUT_REVIEW` with the reason. Also possible for one's own post.
- **In `posts.service.ts`:** `save` with changed content and `restore` refuse when `contentLock(…)` is set (400 "This post is in review. Choose Edit to change it."). Changing content without a lock, or moving to Preparing, empties `approvedVersionId`. Archiving ends an open round and moves the post to the first Preparing status, so a restored post is never "In review" without a round.
- Turning "required" on leaves Ready posts where they are; without `approvedVersionId` they show "Needs approval" and can be requested or overridden. Turning it off leaves open rounds running.
- `waiting` lists open rounds in which `isNeeded` is true for this person at the current step, nearest deadline first, then oldest.

- [ ] **Step 1: Write the failing test** through the real `app`. One workspace with all roles, a second client, and a second review status "Client review" added with Prisma after "In review":

| # | Action | Expected |
|---|---|---|
| 1 | request with step 1 = role Content Manager, step 2 = `eva@out.test` | 201; status "In review"; version `APPROVAL`; only step 1 has reviewers |
| 2 | request with an old revision, empty text, 3,001 characters, a missing step, 11 approvers, a past deadline | 409, then 400 each; no round |
| 3 | author chosen as the only approver; a role that only the author has | 400 naming the step |
| 4 | during review: `PATCH` text, `PATCH statusId`, restore an old version | 400 each; the text is unchanged |
| 5 | Content Manager approves | step 2, status "Client review", Eva has a reviewer row; `approvedVersionId` is empty |
| 6 | decide with the old `step` or `roundId` | 409 |
| 7 | Eva approves (service call with `kind: 'LINK'`) | status "Approved"; `approvedVersionId` holds the text sent in #1 |
| 8 | required on: `PATCH` text; then `edit`, `PATCH` text | 400; status Draft, approval gone, the save works; Ready by `PATCH` → 400 |
| 9 | required off: `PATCH` text on an approved post | 200, still "Approved", `approval.state` is `NONE` |
| 10 | step with two named people; both approve **at once** | exactly one move to the next step, one set of reviewers |
| 11 | one approves while the writer chooses `edit` at the same time, 20 rounds | always either "next step" or "Draft and Cancelled", never Draft with an open round |
| 12 | request changes without, then with a comment | 400; Draft, badge, comment visible, other reviewers no longer `waiting` |
| 13 | role with two clients, one approves | the step is done; the other client is not `waiting` |
| 14 | the only client is deactivated during their step, then decides | 403; the detail shows `gone: true` |
| 15 | step 2 is a role nobody has any more when step 1 ends | round Cancelled, post in Draft, never Ready |
| 16 | override as Content Manager; as Owner without, with a reason | 403; 400; "Approved" and the event with the reason |
| 17 | archive during review, unarchive | round Cancelled, post in Draft |
| 18 | Team Member requests for someone else's post; Client requests | 403, 403 |
| 19 | `writerMayChange` off, Team Member sends other approvers | the defaults are asked |

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement: lock, read, check, write, collect effects, commit, run effects.
- [ ] **Step 4:** Run `test:approval*`, `test:posts*`, `test:safety*`, build → PASS. Run #10 and #11 five times in a row.
- [ ] **Step 5:** Commit: `approval: rounds, decisions, edit and override`

### Task 5: Emails and notifications

**Files:**
- Create in `backend/src/modules/approval/`: `reviewLinks.ts`, `approvalMail.ts`, `approvalMail.spec.ts`, `approvalEffects.ts`, `approvalMail.db.spec.ts`
- Modify: `notifications.service.ts`, `approval.service.ts`, `approval.routes.ts`

**Interfaces:**
- Produces:
  - `createReviewLink(reviewerId): Promise<string>`: 32 random bytes as hex; stores the hash and `now + 14 days`; returns the full address `${frontendUrl}/review/<token>`
  - `findReviewLink(token): Promise<…| null>`
  - `requestMail`, `reminderMail`, `cancelledMail`: pure functions → `{ subject: string; html: string }`
  - `notify(input)` gains `email?: boolean` (default `true`) and data `{ actorName, excerpt, stepName? }`
  - `runEffects(effects)`, `remindReviewer(viewer, workspaceId, postId, reviewerId)`

| Event | In the app | By email |
|---|---|---|
| Approval requested | members who were asked | **everyone** who was asked: sender, note, deadline, first 280 characters of the text, one button to `/review/<token>` |
| Reminder | members still needed | everyone still needed |
| Cancelled by "Edit" or archiving | members of the current step | everyone of the current step |
| Approved (last step), changes requested | author | author, with the comment |

Decisions:
- **Every email has its own link.** A token is stored only as a hash and cannot be sent twice, so "send again" and reminders make a new one. Older links of the same reviewer keep working until the round ends or 14 days have passed; nobody lands on a dead link because a reminder came.
- `mailState` becomes `SENT` or `FAILED` when the mail server has answered. A state `PENDING` for more than two minutes shows as not sent. Sending again: only while the person is still needed, once per minute, by those who may request.
- Mail errors never undo a request or a decision. The log holds the reviewer's id, never the address of the link.
- Deadlines in emails are written with "UTC" until the workspace has a time zone (step 4).
- The author is not told about their own actions. The unread rule for comments (one email until read) does not apply to approval emails.

- [ ] **Step 1: Write the failing tests.** Pure: a note `<img src=x>` and a name `A & <B>` are escaped; a name with a line break leaves the subject on one line; no deadline → no deadline line. Database, through Mailpit: a request to a member and to `eva@…` → two emails with different links; the raw token is in no column of `review_links`; the bell of the member shows 1; approving the last step tells the author in the app and by email; `edit` sends "cancelled" to the current step only; `transporter.sendMail` rejects → the request is still 201 and `mail: 'FAILED'`; `remind` → `SENT` and a second link, the first still works; `remind` again at once → 400; #10 of Task 4 sends each email of step 2 once.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run all approval, posts and safety scripts, build → PASS.
- [ ] **Step 5:** Commit: `approval: emails with review links, notifications`

### Task 6: The public review API

**Files:**
- Create: `backend/src/modules/approval/review.routes.ts`, `review.service.ts`, `review.db.spec.ts`, `backend/src/shared/http/rateLimit.ts`, `rateLimit.spec.ts`
- Modify: `app.ts` (mount `/api/review`, `trust proxy`), `backend/src/shared/config/index.ts`, `backend/.env.example` (`TRUST_PROXY_HOPS=0`), `app.security.spec.ts`

**Interfaces:**
- Consumes: `findReviewLink`, `approvalService.decide({ kind: 'LINK', … })`
- Produces:
  - `rateLimit(options: { max: number; windowMs: number; now?: () => number }): RequestHandler`, by `req.ip`, in memory, forgets old addresses
  - `ReviewPageDto = { post: { text, media: {url, mimeType, altText}[], mediaTitle, authorName, authorImageUrl }, note, dueAt, requestedBy: string, sentTo: string, decision: 'APPROVED' | 'CHANGES_REQUESTED' | null, comments: { author: string; text; createdAt; mine: boolean }[] }`

Decisions:
- The content comes from the round's **version**, not from the post. `authorName` is the LinkedIn profile's name, or the author's. No ids, no workspace name, no other reviewers, no status names, no comments of other steps.
- Unknown token → 404 "This link does not work." Expired, or the round or step ended → 410 with one sentence: approved, changes requested, cancelled ("The writer is changing the post"), or older than 14 days.
- Everything done by link is recorded as such: comment with `linkEmail` and no author, event with `{ linkEmail }`, also when the address belongs to a member. A member's link needs an active membership, as in Task 4.
- 60 requests per minute and address, counted before the token is looked up → 429. `TRUST_PROXY_HOPS` says how many proxies stand in front; with 0, a sent `X-Forwarded-For` is ignored.
- Answers carry `Cache-Control: no-store`. The routes never read the login cookie: whoever has the link acts as the link.

- [ ] **Step 1: Write the failing tests:** `rateLimit` with a false clock: 60 pass, the 61st gets 429, another address passes, after a minute it passes again. Database: 20 × `GET` → nothing decided, no event; the JSON holds exactly the keys above, and neither the workspace's name nor a comment of step 1; approve → 200, the step ends, the event has `linkEmail` and no actor; a second approve by reload → 410; request changes with an empty comment → 400; a comment tells the author with the address as name; `edit` by the writer → the link answers 410; `expiresAt` in the past → 410; a deactivated member's link → 410; a token of round 1 in round 2 → 410; a wrong token, none, and one with 10,000 characters → 404; captured `console` and `morgan` output of all this holds no token.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run all scripts, build → PASS.
- [ ] **Step 5:** Commit: `approval: review by email link`

### Task 7: Reminders

**Files:**
- Create: `backend/src/modules/approval/approvalReminders.ts`, `approvalReminders.db.spec.ts`
- Modify: `backend/src/index.ts`

**Interfaces:** Produces `sendDueReminders(now: Date): Promise<number>` and `startApprovalReminders(): void` (once a minute; one run at a time).

Decisions: As with publishing in design 4, the database holds the date and a timer looks. A round is claimed with `updateMany({ where: { id, state: 'OPEN', dueSentAt: null }, data: { dueSentAt: now } })`; only count 1 sends, so two servers never send twice. `DUE` also fills `dayBeforeSentAt`. Only people still needed in the current step are reminded. A server that was off sends the deadline reminder late, and leaves out a day-before reminder whose deadline has passed. A missed deadline changes no status: the post shows "Overdue". Not started in tests, because `app.ts` does not start it.

- [ ] **Step 1: Write the failing test** with given times: before → 0; a day before → 1 email to the person who has not answered, none to the one who has; the same moment twice, and twice at once → once in total; at the deadline → 1, the post is still in review; a cancelled round → 0.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run, build → PASS.
- [ ] **Step 5:** Commit: `approval: reminders before and at the deadline`

### Task 8: Approval in the editor

**Files:**
- Create in `frontend/components/posts/approval/`: `ApprovalActions.tsx`, `ApprovalPanel.tsx`, `RequestApprovalDialog.tsx`, `ApproverPicker.tsx`, `DecisionBar.tsx`; `frontend/lib/posts/approvalText.ts`, `approvalText.spec.ts`
- Modify: `PostEditor.tsx`, `usePostEditor.ts`, `PostComments.tsx`, `PostHistory.tsx`, `frontend/services/postsService.ts`, `frontend/package.json` (`test`)

**Interfaces:**
- Consumes: the API above; `flush()`, `revision()`, `takeServerPost()` of the editor
- Produces: `ApproverPicker({ value, onChange, members, roles, max })`, also used in Task 9; `approvalLine(approval, now): string | null`, the one line below the header

```
┌ ← Back   Post title         Saved ✓   Score 8.2   ● In review ▾              [Edit] [⋯] ┐
├ In review · step 1 of 2, "In review" · 1 of 2 approved · due Tue 30 Dec, 16:00            ┤
│  text (read-only)                    │  Preview | Approval | Comments (2) | History       │
├ You were asked to review this post.               [Request changes]  [Approve]            ┤
```

Decisions:
- **Request approval** first runs `flush()`; if saving fails, the dialog does not open. It shows every step with its approvers filled in, who could not be used and why ("Nobody has the role Client"), how many people a role asks, a note and a deadline. Without `mayChange` the approvers are only shown. A 409 closes it and shows the newest post.
- Main button: "Request approval" in Preparing, "Edit" when locked. "Approve without review…" stands in the menu, only for Owner and Admin, and asks for the reason.
- **Edit** asks first: in review "This ends the review. 2 people are told."; when approved "The post needs approval again." If a Ready post has no approval, it does not ask.
- The status choice offers only `post.moves` and is disabled when there are none. With "required" on and nothing approved, a Ready post shows "Needs approval".
- Approval panel: per step its approvers and people with their answer, "email not sent" with "Send again", "no longer in the workspace" with the advice to choose Edit and ask someone else. Changes requested: the comment on top, in the panel and as the line below the header.
- While a step with a client or an outside address is open, the comment field says "eva@out.test can read comments of this step."
- The page loads the post again when the window gets the focus, if nothing is unsaved, so a decision by email appears.
- History has a sentence for each new event; with `linkEmail`: "approved with the link sent to eva@…", without a person's name.
- For a client the page shows preview, comments and the decision bar only; Back leads to `/approvals`.

- [ ] **Step 1: Write the failing test** `approvalText.spec.ts`: each state, one step without "step 1 of 1", overdue, changes requested. Run `npm test` → FAIL. Implement → PASS.
- [ ] **Step 2:** Build the components. Type check, `npx eslint components/posts lib/posts services/postsService.ts`, `npm run build` → no errors.
- [ ] **Step 3: In the browser** with two users: type and at once request approval → the reviewer sees the last word; approve; request changes → the writer sees the comment after changing back to the window; Edit asks and unlocks; override as Owner; the same post open in two windows, approve in one, decide in the other → a clear message, no wrong state; stop Mailpit, request → "email not sent", start it, "Send again" works; phone width (375 px).
- [ ] **Step 4:** Commit: `approval: request, decide and follow in the editor`

### Task 9: Settings page "Approvals"

**Files:**
- Create: `frontend/components/settings/approvals/ApprovalSettingsPage.tsx`, `frontend/app/settings/workspace/approvals/page.tsx`, `frontend/services/approvalSettingsService.ts`
- Modify: `frontend/components/settings/settingsNavConfig.ts` (entry "Approvals" after "Members")

Decisions: A switch "Posts need approval", with one sentence on what changes; one card per review step with `ApproverPicker`; default deadline ("No deadline", or days); a switch "Writers may change the approvers". One Save button; leaving with changes asks. Approvers who left are marked and can be removed. If approval is on and a step has no approver, a hint says that writers must choose one each time. For everyone but Owner and Admin the page is read-only; clients get "You cannot see this page". Role names as on the Members page.

- [ ] **Step 1:** Implement. **Step 2:** Type check, lint, build → no errors.
- [ ] **Step 3: In the browser:** save, reload; approver as role, member and new address; a member's address turns into the member; Content Manager sees it read-only; phone width.
- [ ] **Step 4:** Commit: `approval: settings page`

### Task 10: The page behind the email link

**Files:**
- Create: `frontend/app/review/[token]/page.tsx`, `frontend/components/review/ReviewPage.tsx`, `frontend/services/reviewService.ts`
- Modify: `frontend/middleware.ts` (`/review` is public)

Decisions: No sidebar, no sign-in, no app data. Top: "Anna asks you to review a LinkedIn post", note, deadline. Middle: `LinkedInPreview` and the comments of this step. Bottom: "Approve", "Request changes" (opens a required comment field), "Comment". Loading only reads; each decision is its own click. After it: "Thank you. You approved this post.", without any decision buttons. A 410 shows its sentence, a 404 "This link does not work. Ask the sender for a new one.", no connection "Try again". `reviewService` sends the header and no cookies. The page sets `referrer: no-referrer` and `robots: noindex`, and loads nothing from other hosts. Media links open in a new tab without a referrer.

- [ ] **Step 1:** Implement. **Step 2:** Type check, lint, build → no errors.
- [ ] **Step 3: In the browser**, in a private window without sign-in: open the link from Mailpit; reload five times → still undecided; comment; approve; open again → finished; request changes without a comment → not possible; Edit as the writer while the page is open, then approve → the sentence, nothing approved; the network list shows no token in an API address; post with three images and one with a PDF; phone width; signed in as another user in the same browser → still counts as the link.
- [ ] **Step 4:** Commit: `approval: review page for email links`

### Task 11: "Waiting for me", list and bell

**Files:**
- Create: `frontend/app/(dashboard)/approvals/page.tsx`, `frontend/components/posts/approval/WaitingForMe.tsx`, `ApprovalBadge.tsx`
- Modify: `frontend/components/Sidebar/sampleData.tsx`, `frontend/app/layout-wrapper.tsx` (badge number), `PostsList.tsx`, `NotificationBell.tsx`, `frontend/services/notificationsService.ts`, `postsService.ts`

Decisions: The sidebar gets "Waiting for me" (`/approvals`) under Posts, with the number for the active workspace, refreshed like the bell and after each decision. The page lists the posts with writer, step and deadline; a click opens the post, where the decision is made. Empty: "Nothing waits for you." In `/posts`, rows show "1 of 2 approved", "Changes requested", "Overdue" or "Needs approval". The bell has a sentence per type. Clients see only "Waiting for me", "Posts" and account settings in the sidebar; "Write post" and the AI pages answer 403 for them already.

- [ ] **Step 1:** Implement. **Step 2:** Type check, lint, build → no errors.
- [ ] **Step 3: In the browser:** as Content Manager the number falls after a decision; as Client only the sent post is listed, its page works, no error message appears; every bell entry leads to its post, also from another workspace.
- [ ] **Step 4:** Commit: `approval: waiting for me, badges and bell`

### Task 12: Final check

- [ ] **Step 1:** Run `test:safety`, `test:safety:db`, `test:posts`, `test:posts:db`, `test:approval`, `test:approval:db`, `test:models`, both builds, `npm test` in `frontend/` → all succeed.
- [ ] **Step 2: The design's "done when", in the browser.** Add "Client review" with a script in the scratch folder (the page for it comes in step 3). Approval required on; step 1 = role Content Manager, step 2 = an outside address. Write by hand with an image → request → approve in the app → approve from Mailpit in a private window → "Approved". Edit → asks, Draft, needs approval again. The history tells the whole story in the right order.
- [ ] **Step 3:** With approval off, the flow of step 1 works unchanged: Draft → Approved by the status choice, editing stays possible.
- [ ] **Step 4:** Remove the test data. Commit fixes. Report what was not tested.

## Calls made in this plan

1. **Every email has its own link**, instead of one link per reviewer and round. A stored hash cannot be sent again, and a reminder must not break the first email. All links of a round end together.
2. **Clients and email reviewers see only comments of their own step.** The design says "this round's comments"; with an internal step before the client step, that would show internal remarks to the client.
3. An answer is final. Whoever approved by mistake writes a comment, or asks the writer to choose Edit.
4. If a later step has nobody left to ask, the round ends and the post returns to Draft. It never skips a step.
5. Someone who reviews in two steps is asked twice, once per step.
6. Posts already in Ready when approval is switched on stay there, marked "Needs approval". Step 4 must not send them; it checks `approvedVersionId`.
7. A second review step can be created in the app only from step 3 on. Until then the app has the one step "In review"; two steps are tested with a script.
8. The role Client asks **every** client of the workspace. Agencies with several customers in one workspace should name the person instead; the dialog shows how many people a role asks.
9. Clients cannot connect a LinkedIn profile today (`connections.manage`), although the design lets them see posts "on a profile they connected". The rule is built; whether clients may connect one is a question for step 4.

**Needed from the owner before real clients get these emails:** an email provider and a sending domain, and on the server `FRONTEND_URL` and `TRUST_PROXY_HOPS`.
