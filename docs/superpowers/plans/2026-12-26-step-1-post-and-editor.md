# Step 1: Post and Editor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every text, written by hand or by one of the AI flows, becomes one saved post with image, comments, versions and history, and is found again in `/posts`.

**Architecture:** A new `Post` record replaces the generation run as the place where text is edited; runs stay as AI data. Rules (who, which status change, which media, when a version is kept) are pure functions; one service applies them. Every save carries the post's `revision`, so nobody overwrites someone else silently. The five AI flows no longer show their own editor: they turn the run into a post and open `/posts/[id]`.

**Tech Stack:** Express 4, TypeScript 5.3, Prisma 6, Postgres 16, zod 3; Next 16, React 19, Redux Toolkit, shadcn/ui on Base UI. Backend tests are `*.spec.ts` with `node:assert/strict`, run by `ts-node --transpile-only`; database tests use `backend/src/shared/testing/localDb.ts`.

**Spec:** `docs/superpowers/specs/2026-12-26-naplinc-main-app-design.md`, sections 5, 8.4 and 10.

## Global Constraints

- No new npm packages.
- No test calls OpenAI or LinkedIn. Mail goes only to Mailpit. **A real run of the AI flows costs money: ask the owner first.**
- LinkedIn text limit: 3,000 characters (`string.length`, as today). Files: 25 MB each, as today.
- Media: either 1–20 images (JPG, PNG, GIF) or one PDF with a title.
- Rules look at a status's **group**, never at its name.
- Refusals: `401` no login, `403 {"error":"Forbidden"}`, `404` for a post that is not in this workspace, `400 {"error": "<sentence for the user>"}`, `409` for a save on an old revision.
- Buttons that do not work yet are not shown: Request approval (step 2), Schedule and Publish (step 4), closing line (step 5), the image tabs AI, Unsplash and Embed.
- Work on branch `main-app/step-1-posts`, started from the branch or `main` that holds the backend type fixes. `npm run build` must pass in `backend/` and `frontend/` after every task.
- The schema is applied by `prisma db push`, as today. After a schema change run `npx prisma generate` in `backend/` and restart the dev server. All changes only add tables and columns.

## Review Focus

1. The connection drops after the server saved but before the answer arrived: the next save must not show a conflict with oneself → Task 6.
2. An AI or pasted text is longer than 3,000 characters: nothing is cut off; the counter turns red and the post cannot be marked Approved → Tasks 1, 6.
3. A content plan is saved again, which today deletes and recreates all its items: a post stays linked to its item → Task 3.
4. A CSV from Excel in German or with line breaks inside a cell, or saved in an old encoding: read correctly or refused with a clear sentence, never imported as garbage → Task 5.
5. A notification or email points to a post in a workspace that is not the active one: it opens, instead of "not found" → Task 10.

## Data model (Task 1 adds all of it)

```prisma
enum PostStatusGroup  { PREPARING REVIEW READY PUBLISHED }
enum PostPublishState { NONE SCHEDULED PUBLISHING PUBLISHED FAILED NEEDS_CHECK }
enum PostOrigin       { MANUAL GENERATION PLAN_ITEM REPURPOSE IMPORT }
enum PostVersionReason { CREATED EDIT RESTORE APPROVAL PUBLISH }
enum PostEventType    { CREATED EDITED STATUS_CHANGED RESTORED ARCHIVED UNARCHIVED }
enum NotificationType { POST_COMMENT }
```

| Model | Fields besides `id`, `createdAt` |
|---|---|
| `PostStatus` | workspaceId, group, name, color, sequence; unique (workspaceId, name) |
| `Post` | workspaceId, authorId?, lastEditorId?, statusId, text, mediaTitle?, profileId?, revision (0), publishState (NONE), scheduledAt?, publishedAt?, linkedinUrl?, failureReason?, origin, generationRunId? **unique**, planItemId? **unique**, repurposeSessionId?, qualityReview Json?, archivedAt?, updatedAt; index (workspaceId, archivedAt, updatedAt, id) |
| `PostMedia` | postId, assetId, sequence, altText (""); unique (postId, sequence) |
| `PostVersion` | postId, authorId?, reason, content Json (`PostContent`) |
| `PostComment` | postId, authorId?, parentId?, text, resolvedAt?, resolvedById? |
| `PostEvent` | postId, actorId?, type, data Json |
| `Notification` | userId, workspaceId, type, postId?, data Json, readAt?; index (userId, readAt, createdAt) |

Deleting a workspace deletes all of it. Deleting a user, run, plan item, repurpose session or LinkedIn connection only empties the link (`SetNull`); a user's own notifications are deleted. The scheduling fields are there for step 4 and are not written now.

## API

All under `/api/workspaces/:workspaceId/posts`, except notifications.

| Route | Body → answer |
|---|---|
| `GET /` | query `search, statusId, authorId, profileId, from, to, archived, cursor, limit` → `{items: PostListItem[], nextCursor}`; newest change first; `from`/`to` are ISO times on `updatedAt` |
| `GET /options` | → `{statuses, authors, profiles}` for filters and the editor |
| `POST /` | `{planItemId?}` → 201 `{post}` |
| `POST /from-run` | `{runId, text?, planItemId?}` → `{post, created}` |
| `POST /import` | `{files: {name, content}[], dryRun}` → `{drafts: {source, text}[], created: number}` |
| `GET /:postId` | → `{post: PostDetail}` |
| `PATCH /:postId` | `{revision, text?, media?: {assetId, altText}[], mediaTitle?, profileId?, statusId?}` → `{post}` or 409 `{error: "Conflict", post}` |
| `POST /:postId/archive`, `/unarchive`; `DELETE /:postId` | → `{post}`; 204 |
| `GET /:postId/versions`; `POST /:postId/versions/:versionId/restore` | `{revision}` → `{post}` or 409 |
| `GET /:postId/events` | → `{events}` |
| `GET`, `POST /:postId/comments`; `PATCH /:postId/comments/:commentId` | `{text, parentId?}`; `{resolved}` → `{comments}` |
| `POST /:postId/quality-review`, `/quality-review/remediate` | same bodies and answers as the run routes today |
| `/api/notifications`: `GET /`, `GET /unread-count`, `POST /read` | `{ids}` or `{all: true}`; only one's own |

---

### Task 1: Model, permissions and rules

**Files:**
- Modify: `backend/prisma/schema.prisma`, `backend/src/modules/workspaces/permissions.ts`, `permissions.spec.ts`, `backend/package.json`
- Create in `backend/src/modules/posts/`: `postRules.ts`, `postRules.spec.ts`

**Interfaces:**
- Produces:
  - `WorkspaceAction` gains `'posts.read'`, `'posts.create'` (Owner, Admin, Content Manager, Team Member) and `'posts.editAny'` (Owner, Admin, Content Manager)
  - `type PostContent = { text: string; media: { assetId: string; altText: string }[]; mediaTitle: string | null; profileId: string | null }`
  - `canEditPost(role: WorkspaceMemberRole, isAuthor: boolean): boolean`
  - `mediaProblem(mimeTypes: string[], mediaTitle: string | null): string | null`
  - `moveProblem(from: PostStatusGroup, to: PostStatusGroup, content: PostContent): string | null`
  - `needsVersion(last: { createdAt: Date; content: PostContent } | null, current: PostContent, now: Date): boolean`
  - `DEFAULT_STATUSES: { group; name; color; sequence }[]`: Draft, In review, Approved, Published, one per group in this order
  - `POST_TEXT_MAX = 3000`, `POST_TEXT_STORE_MAX = 10000`
  - script `test:posts` (pure) and `test:posts:db`

Decisions: In step 1 a post moves only between Preparing and Ready. Review comes with step 2, Published only from posting in step 4. Ready needs a text of 1–3,000 characters, or media with at most 3,000 characters. A draft may be longer, up to 10,000, so a long text can be shortened instead of being cut. Clients see no posts yet: "sent to them" starts in step 2.

- [ ] **Step 1: Write the failing tests.** In `permissions.spec.ts` add the three rows (50 combinations instead of 35). In `postRules.spec.ts`:

```ts
const content = (text: string, media: PostContent['media'] = []): PostContent => ({ text, media, mediaTitle: null, profileId: null });
const image = { assetId: 'a', altText: '' };

assert.equal(canEditPost('CONTENT_MANAGER', false), true);
assert.equal(canEditPost('TEAM_MEMBER', true), true);
assert.equal(canEditPost('TEAM_MEMBER', false), false);
assert.equal(canEditPost('CLIENT', true), false);

assert.equal(mediaProblem([], null), null);
assert.equal(mediaProblem(Array(20).fill('image/png'), null), null);
assert.match(mediaProblem(Array(21).fill('image/png'), null)!, /20/);
assert.equal(mediaProblem(['application/pdf'], 'Guide'), null);
assert.match(mediaProblem(['application/pdf'], ' ')!, /title/);
assert.match(mediaProblem(['application/pdf', 'application/pdf'], 'x')!, /one PDF/);
assert.match(mediaProblem(['image/png', 'application/pdf'], 'x')!, /either/);
assert.match(mediaProblem(['image/webp'], null)!, /JPG, PNG or GIF/);

assert.equal(moveProblem('PREPARING', 'READY', content('Hi')), null);
assert.equal(moveProblem('READY', 'PREPARING', content('')), null);
assert.equal(moveProblem('PREPARING', 'READY', content('', [image])), null);
assert.match(moveProblem('PREPARING', 'READY', content('  '))!, /empty/);
assert.match(moveProblem('PREPARING', 'READY', content('x'.repeat(3001)))!, /3,000/);
for (const to of ['REVIEW', 'PUBLISHED'] as const) assert.ok(moveProblem('PREPARING', to, content('Hi')));
assert.ok(moveProblem('PUBLISHED', 'PREPARING', content('Hi')));

const now = new Date('2026-12-26T10:00:00Z');
const minutesAgo = (n: number) => new Date(now.getTime() - n * 60_000);
assert.equal(needsVersion(null, content('a'), now), true);
assert.equal(needsVersion({ createdAt: minutesAgo(9), content: content('a') }, content('b'), now), false);
assert.equal(needsVersion({ createdAt: minutesAgo(10), content: content('a') }, content('b'), now), true);
assert.equal(needsVersion({ createdAt: minutesAgo(60), content: content('a') }, content('a'), now), false);
```

- [ ] **Step 2:** Run `npm run test:posts` and `npm run test:safety` → FAIL.
- [ ] **Step 3:** Add the schema (with relation fields on the existing models), the permissions and `postRules.ts`.
- [ ] **Step 4:** Run `npx prisma generate`, `npx prisma db push`, both scripts, `npm run build` → success; the push reports no data loss.
- [ ] **Step 5:** Commit: `posts: data model, permissions and rules`

### Task 2: Posts API

**Files:**
- Create: `backend/src/shared/http/httpError.ts`; in `backend/src/modules/posts/`: `posts.validation.ts`, `posts.service.ts`, `posts.controller.ts`, `posts.routes.ts`, `posts.db.spec.ts`
- Modify: `workspaces.routes.ts` (mount), `backend/src/shared/testing/localDb.ts`

**Interfaces:**
- Consumes: everything from Task 1; `requireAction`, `workspacesService.assertCan`
- Produces:
  - `class HttpError extends Error { constructor(status: number, message: string, body?: object) }` and `handle(fn: (req, res) => Promise<unknown>): RequestHandler`, which turns `HttpError`, `Error('Forbidden')` and zod errors into the answers of the Global Constraints
  - `type PostViewer = { userId: string; role: WorkspaceMemberRole }`
  - `postsService.create(viewer, workspaceId, input: { origin: PostOrigin; text: string; generationRunId?; planItemId?; repurposeSessionId? }): Promise<PostDetail>`
  - `postsService.get(viewer, workspaceId, postId): Promise<PostDetail>`; also `list`, `options`, `save`, `restore`, `archive`, `unarchive`, `remove`, `listVersions`, `listEvents`
  - `ensureStatuses(workspaceId: string): Promise<PostStatus[]>`: creates the four defaults only when the workspace has none; safe when called twice at once (`createMany` with `skipDuplicates`)
  - `PostListItem = { id, text (first 280 characters), status, author, profile, origin, mediaCount, thumbnailUrl, commentCount, updatedAt, archivedAt }`
  - `PostDetail = PostContent & { id, revision, status, author, profile, media with url and mimeType, publishState, origin, generationRunId, ideationSessionId, generationIssues, qualityReview, planItem: {id, title, description} | null, canEdit, archivedAt, createdAt, updatedAt }`
  - test helper `createTestAsset(workspaceId, userId, mimeType): Promise<string>` and `callAs(base, user, method, path, body?)`, moved out of `requireAction.db.spec.ts`

How saving works, in one transaction: load the post in this workspace → check `canEdit`, not archived, not Published → check media (assets must belong to this workspace), profile (a personal profile of this workspace) and status → `needsVersion(latest, contentBeforeSave)` stores the content **before** the change → `updateMany({ where: { id, revision } })` with `revision: { increment: 1 }`; count 0 means 409 with the current post. Creating stores version CREATED. An `EDITED` event is added unless the same person already has one on this post from the last 10 minutes, so typing does not fill the history but every person's change is in it. Restoring first keeps the present content as a version, then adds `RESTORED`.

- [ ] **Step 1: Write the failing database test** through the real `app`, one workspace with all five roles plus a second workspace. Assertions:

| # | Action | Expected |
|---|---|---|
| 1 | Team Member creates | 201, status Draft, revision 0; the workspace now has exactly four statuses, also after two creates at once |
| 2 | save `{revision: 0, text: 'A'}`, then again with revision 0 | 200 with revision 1 and one EDITED event; then 409 whose `post.text` is `A` |
| 3 | two saves with the same revision at once | one 200, one 409 |
| 4 | another Team Member saves; Content Manager saves; Client reads, lists | 403; 200 and a second EDITED event with that person; 403, 403 |
| 5 | a user of the other workspace reads the post; the post's id is used under the other workspace | 403; 404 |
| 6 | save with an asset or profile of the other workspace | 400, nothing changed |
| 7 | two images with alt texts, then in reversed order | the order and alt texts are kept |
| 8 | restore the first version after an edit | old text and media are back, one more version, event RESTORED |
| 9 | move to Approved with text; with 3,001 characters; to In review | 200; 400; 400 |
| 10 | delete an active post; archive, save, delete | 400; 200, 400, 204 |
| 11 | list with `search: '50%'`, each filter, and 3 posts with `limit: 2` | only matching posts; `%` is not a wildcard; the second page holds the third post, no repeats |
| 12 | delete the author's user row | the post is still there, author `null` |

- [ ] **Step 2:** Run `npm run test:posts:db` → FAIL with 404.
- [ ] **Step 3:** Implement. Reading needs `posts.read`, all else `posts.create`, by `requireAction` on the router; the per-post check is in the service.
- [ ] **Step 4:** Run `test:posts`, `test:posts:db`, `test:safety:db`, `npm run build` → PASS.
- [ ] **Step 5:** Commit: `posts: create, save with revision, versions, history, list, archive`

### Task 3: Posts from AI runs and plan items

**Files:**
- Create: `backend/src/modules/posts/postsFromRuns.service.ts`, `postsFromRuns.db.spec.ts`, `backend/src/modules/contentPlanning/matchPlanItems.ts`, `matchPlanItems.spec.ts`
- Modify: `posts.routes.ts`, `posts.controller.ts`, `contentPlanning.service.ts` (`persistAgent2PlanItemsAndStatus`, `updatePlanManual`, the two plan reads with `items`), `postGeneration.service.ts`

**Interfaces:**
- Consumes: `postsService.create`, `postsService.get`
- Produces:
  - `openRunAsPost(viewer, workspaceId, input: { runId: string; text?: string; planItemId?: string }): Promise<{ post: PostDetail; created: boolean }>`
  - `matchPlanItems(existing: { id: string; title: string }[], nextTitles: string[], options: { matchPosition: boolean }): (string | null)[]`: the id to keep for each new row
  - plan items in the API gain `post: { id, statusName, statusGroup } | null`
  - `reviewPostQuality(viewer, workspaceId, postId, text)` and `remediatePostQuality(...)`, which call the existing two LLM functions and store the review on the post

Decisions:
- One post per run (`generationRunId` is unique). On a unique violation, load and return the existing post. Only the run's own user can create it; afterwards everyone who may see posts can open it.
- `text` is the run's text with `**bold**` already turned into LinkedIn letters by the frontend; it is used only when the post is created. Without it the run's `final.postText` is used.
- Origin: `REPURPOSE` when the run's `intake.source` starts with `content_repurpose`, with the session id from `intake.templateFields.contentRepurposeSessionId`; `PLAN_ITEM` when a plan item is given; otherwise `GENERATION`.
- If the plan item already has a post, a run's post is created without the item, so no text is lost. `POST /` with such an item returns the existing post.
- `generationIssues` are the run's validation issues, only while `revision` is 0. `ideationSessionId` only for the run's own user.
- Matching plan items: same title first, each id once; with `matchPosition` (manual save, same number of rows) also the same position for rows still open. AI regeneration matches by title only. Kept rows are updated, new ones created, the rest deleted.

- [ ] **Step 1: Write the failing tests**

```ts
const items = [{ id: '1', title: 'A' }, { id: '2', title: 'B' }];
assert.deepEqual(matchPlanItems(items, ['A', 'B'], { matchPosition: true }), ['1', '2']);
assert.deepEqual(matchPlanItems(items, ['B', 'A'], { matchPosition: true }), ['2', '1']);
assert.deepEqual(matchPlanItems(items, ['A', 'B new'], { matchPosition: true }), ['1', '2']);
assert.deepEqual(matchPlanItems(items, ['B'], { matchPosition: true }), ['2']);
assert.deepEqual(matchPlanItems(items, ['A', 'B new'], { matchPosition: false }), ['1', null]);
assert.deepEqual(matchPlanItems([{ id: '1', title: 'A' }], ['A', 'A'], { matchPosition: true }), ['1', null]);
```

Database test with inserted runs, no AI: a run opened twice, and twice at once, gives one post; the text is kept after editing and opening again; an unfinished run → 400; another user's run → 404; each of the sources `ghostwriter`, `ideation_chat`, none, and `content_repurpose_documents` gives the right origin; a plan item's post is still linked after `updatePlanManual` with one changed title; removing that row keeps the post with `planItem: null`; the quality route on a handwritten post with an empty text → 400.

- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Extract nothing from the LLM code; only call it.
- [ ] **Step 4:** Run `test:posts`, `test:posts:db`, `npm run build` → PASS.
- [ ] **Step 5:** Commit: `posts: open AI runs and plan items as posts`

### Task 4: Comments and notifications

**Files:**
- Create: `backend/src/modules/posts/postComments.service.ts`, `backend/src/modules/notifications/notifications.service.ts`, `notifications.routes.ts`, `backend/src/modules/notifications/notifications.db.spec.ts`
- Modify: `posts.routes.ts`, `posts.controller.ts`, `app.ts` (mount `/api/notifications` behind `authenticate`)

**Interfaces:**
- Produces:
  - `notificationsService.notify(input: { userId: string; workspaceId: string; type: NotificationType; postId: string; data: { actorName: string; excerpt: string } }): Promise<void>`; steps 2 and 4 add types
  - `NotificationDto = { id, type, postId, workspaceId, workspaceName, data, readAt, createdAt }`
  - `CommentDto = { id, parentId, author: {id, name, imageUrl} | null, text, resolvedAt, createdAt }`

Decisions: Everyone who can read a post can comment (1–2,000 characters). A reply belongs to a top comment; replying to a reply is refused. Solving: the comment's author, the post's author, or `posts.editAny`; only top comments. A new comment tells the post's author, not the person who wrote it. An email is sent as well, but not while that author has an unread comment notification for the same post, so ten comments send one email; switching emails off comes in step 5. The email links to `/posts/<id>?workspace=<workspaceId>`, and all names and text go through `escapeHtml`. A mail error is logged and never fails the comment. Comments do not change the post's `revision`.

- [ ] **Step 1: Write the failing test:** Content Manager comments `<b>Hi</b>` on a Team Member's post → the author has 1 unread and one email with `&lt;b&gt;Hi&lt;/b&gt;` and the link; a second comment → 2 unread, still one email; the author comments → no notification; reply to a reply → 400; a parent of another post → 400; Client → 403; solve by an unrelated Team Member → 403, by the author → solved; `POST /read` with someone else's id changes nothing; a removed member no longer sees notifications of that workspace; mail host unreachable (stub `transporter.sendMail` to reject) → the comment is still 201.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement.
- [ ] **Step 4:** Run all four `test:posts*` and `test:safety*` scripts, `npm run build` → PASS.
- [ ] **Step 5:** Commit: `posts: comments and notifications`

### Task 5: Upload several drafts

**Files:**
- Create: `backend/src/modules/posts/draftImport.ts`, `draftImport.spec.ts`
- Modify: `posts.routes.ts`, `posts.controller.ts`, `posts.validation.ts`, `posts.db.spec.ts`

**Interfaces:**
- Produces: `parseDraftFiles(files: { name: string; content: string }[]): { source: string; text: string }[]`; throws `HttpError(400, …)` naming the file

Decisions: `.txt` and `.md`: one file, one draft. `.csv`: first row holds the column names, one must be `text` (any case); `,` or `;`, whichever stands more often in the first row; quotes, doubled quotes and line breaks in cells as in RFC 4180. Empty rows are skipped. At most 100 drafts and 10,000 characters each. A file with `\uFFFD` was not saved as UTF-8 and is refused. `dryRun` returns the drafts and creates nothing; otherwise all are created in one transaction with origin `IMPORT`, or none.

- [ ] **Step 1: Write the failing tests**

```ts
const csv = (content: string) => parseDraftFiles([{ name: 'a.csv', content }]).map((d) => d.text);
assert.deepEqual(csv('text\nOne\nTwo\n'), ['One', 'Two']);
assert.deepEqual(csv('\uFEFFTitle;Text\r\nx;"One; two\nline ""2"""\r\n'), ['One; two\nline "2"']);
assert.deepEqual(csv('text\n"a"\n\n  \n'), ['a']);
assert.throws(() => csv('title\nOne'), /text/);
assert.throws(() => csv('text\n"open'), /a\.csv/);
assert.throws(() => csv('text\nGr\uFFFDn'), /UTF-8/);
assert.throws(() => csv('text\n' + 'x\n'.repeat(101)), /100/);
assert.deepEqual(parseDraftFiles([{ name: 'n.TXT', content: ' Hi\n' }]), [{ source: 'n.TXT', text: 'Hi' }]);
assert.throws(() => parseDraftFiles([{ name: 'a.docx', content: 'x' }]), /CSV or text/);
```

Database test: `dryRun` creates no post; a real import of two creates two Drafts.

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run `test:posts`, `test:posts:db`, build → PASS.
- [ ] **Step 5:** Commit: `posts: import drafts from CSV and text files`

### Task 6: The editor page

**Files:**
- Create: `frontend/services/postsService.ts`, `frontend/lib/posts/saveQueue.ts`, `saveQueue.spec.ts`, `frontend/lib/posts/imageToPng.ts`, `frontend/app/(dashboard)/posts/[postId]/page.tsx`; in `frontend/components/posts/`: `PostEditor.tsx`, `usePostEditor.ts`, `PostTextArea.tsx`, `PostMedia.tsx`, `LinkedInPreview.tsx`, `ConflictDialog.tsx`
- Modify: `frontend/package.json` (script `test`: `node --experimental-strip-types --disable-warning=ExperimentalWarning lib/posts/saveQueue.spec.ts`), `frontend/tsconfig.json` (exclude `**/*.spec.ts`), `PostQualityScorePopover.tsx` (takes `onReview(text)` and `onRemediate(input)` instead of `runId`)

**Interfaces:**
- Consumes: the API above
- Produces:
  - `createSaveQueue(options: { revision: number; save: (revision: number, change: PostChange) => Promise<{ revision: number }>; isConflict: (e: unknown) => ServerPost | null; matches: (server: ServerPost, change: PostChange) => boolean; onState: (s: SaveState) => void }): { push(change: PostChange): void; flush(): Promise<void>; retry(): Promise<void>; resolve(revision: number): void }`
  - `type SaveState = { kind: 'saved' | 'waiting' | 'saving' } | { kind: 'error'; message: string } | { kind: 'conflict'; server: ServerPost }`
  - `LinkedInPreview({ text, media, mediaTitle, authorName, authorImageUrl })` and `PostTextArea`, taken out of the 889-line `TextPostEditorPreviewView.tsx`, which itself stays until Task 9

Decisions: Saving waits 1.2 s after typing, as today, and at once for media, profile and status. **One save at a time, never aborted**; changes made meanwhile are merged and sent next. After a 409, if the server's post already equals what was sent, it counts as saved. Otherwise saving stops and the dialog shows both texts with "Keep mine" (saves again on the new revision) and "Use theirs". An error keeps the change and offers "Try again". Leaving the page flushes; closing the tab with unsaved changes asks. WebP becomes PNG in the browser through a canvas.

Layout as in design 5.3: top row Back (to `/posts`), first line of the text as title, save state, score, status choice (Draft, Approved); left text and media; right the tabs Preview, Comments, History (the last two in Task 7); below on phones. The bottom row holds bold, italic, list, emoji, media, the counter `1,240 / 3,000` and the profile. The page hides the app frame with `setHideChrome`, as the present editor does. Without `canEdit`, or when archived, everything is read-only with one line saying why. The Conversation button appears only with `ideationSessionId`, and uses `generationRunId` as its run. `generationIssues` show as today.

- [ ] **Step 1: Write the failing test** `saveQueue.spec.ts` with a fake `save` that is answered by hand: two pushes during one save → exactly one more save holding both; revisions are passed on 0, 1, 2; a rejected save → `error`, `retry` sends the same change; a conflict whose server post matches → `saved` and the next save uses the server's revision; a real conflict → `conflict`, further pushes send nothing until `resolve(revision)`; `flush` resolves only when nothing is waiting.
- [ ] **Step 2:** Run `npm test` in `frontend/` → FAIL. **Step 3:** Implement the queue. Run → PASS.
- [ ] **Step 4:** Build the page and components. An unknown post shows "This post does not exist or was deleted" with a link to `/posts`.
- [ ] **Step 5:** `npx tsc --noEmit`, `npx eslint components/posts lib/posts services/postsService.ts`, `npm run build` → no errors.
- [ ] **Step 6: In the browser**, on a post made with `POST /posts`: type, reload, text is there; add three images, reorder, describe, reload; add a WebP; replace them with a PDF; paste 3,200 characters → red counter, Approved refused with the reason; open the post in two tabs and edit both → the dialog appears, both choices work; stop the backend, type, start it, "Try again" saves. Phone width (375 px) works.
- [ ] **Step 7:** Commit: `posts: editor page with safe autosave and media`

### Task 7: Comments and history in the editor

**Files:**
- Create in `frontend/components/posts/`: `PostComments.tsx`, `PostHistory.tsx`
- Modify: `PostEditor.tsx`, `postsService.ts`

**Interfaces:** Consumes: comment, version and event routes; `flush()` and `resolve()` of the save queue.

Comments: threads, oldest first, solved ones folded; the tab shows the number of open ones; loaded when the page opens and when the window gets focus. History: events and versions in one list, newest first ("Anna changed the text, 26 Dec, 10:14"); a version opens a preview with "Restore this version". Restoring first flushes unsaved text.

- [ ] **Step 1:** Implement. **Step 2:** Type check, lint and build → no errors.
- [ ] **Step 3: In the browser:** comment, reply, solve, reopen; restore an old version while text is unsaved → the unsaved text is found as a version.
- [ ] **Step 4:** Commit: `posts: comments and history in the editor`

### Task 8: Posts list and "Write post"

**Files:**
- Create: `frontend/app/(dashboard)/posts/page.tsx`, `posts/new/page.tsx`; in `frontend/components/posts/`: `PostsList.tsx`, `PostsFilters.tsx`, `WritePost.tsx`, `ImportDraftsDialog.tsx`
- Modify: `frontend/components/Sidebar/sampleData.tsx`

Decisions: The sidebar gets a first section "Posts" with "Write post" (`/posts/new`) and "Posts" (`/posts`, `matchChildPaths`). "Write post" shows four cards: write by hand (creates the post and opens it), generate with AI (`/content-creation/post-generation`), repurpose a document or link (`/content-creation/content-repurpose`), upload several drafts. The import dialog reads the files, shows the drafts from `dryRun`, then "Create 12 posts". Filters live in the address, so Back returns to the same list. A date filter means "last changed", whole days in the user's time zone. Row menu: Archive; in the Archived view: Restore, Delete for good (asks first).

- [ ] **Step 1:** Implement. **Step 2:** Type check, lint, build → no errors.
- [ ] **Step 3: In the browser:** empty state; write by hand; a double click on the card makes one post; import a CSV of three; every filter, search, Back; load a second page; archive, restore, delete for good; phone width.
- [ ] **Step 4:** Commit: `posts: list, write post, import`

### Task 9: All flows end in the editor

**Files:**
- Create: `frontend/components/posts/OpenRunAsPost.tsx`
- Modify: `TextPostGenerationView.tsx`, `TextPostAgentPipelineView.tsx`, `DocumentsAgentPipelineView.tsx`, `GhostwriterView.tsx`, `ConversationView.tsx`, `PostGenerationHistoryPanel.tsx` and its users, `PlanDetailView.tsx`, `planApiMappers.ts`, `content-planning/types.ts`, `components/contentCreation/index.ts`
- Delete: `TextPostEditorPreviewView.tsx`, `saveDraftPostText` in both services, `patchDraft`, and its route `PATCH /:workspaceId/post-generation-runs/:runId`, after `grep` shows no other use

**Interfaces:**
- Consumes: `POST /posts/from-run`, `POST /posts`
- Produces: `OpenRunAsPost({ workspaceId, runId, text, planItemId? })`: calls `from-run` once with `markdownEmphasisToLinkedInUnicode(text)` **uncut**, then `router.replace('/posts/<id>')`; shows a spinner, and on error "Try again"

Decisions: Every entry in the generation history opens the same way, so old generations get their post when opened. The flows' own preview states and their "back to inputs" are removed; Back in the editor goes to `/posts`. In a content plan the button "Create Post", which today only changes a label on the screen, becomes "Write this post" with two choices: "Generate with AI" (from-scratch form with `?planItemId=`, idea filled from title and description) and "Write by hand" (the editor shows the item's title and description above the text). With a post it says "Open post" and shows that post's status. The buttons "Edit" and "Regenerate" beside it are also only for show, and are removed; editing the plan works in the Plan tab.

- [ ] **Step 1:** Replace the editor in the five views and the history panel; connect the plan items.
- [ ] **Step 2:** `grep -rn "TextPostEditorPreviewView\|saveDraftPostText\|patchDraft" frontend backend/src` → nothing. Type check, lint, both builds, all backend test scripts → PASS.
- [ ] **Step 3: In the browser without AI cost:** insert completed runs with the sources `ghostwriter`, `ideation_chat`, none, and `content_repurpose_documents` by a script in the scratch folder; open them from the history → each is one post, also when opened twice; "Write this post" by hand from a plan item; change the plan's title of that item and save → still "Open post". Remove the inserted rows.
- [ ] **Step 4:** Commit: `posts: every writing flow opens the post editor`

### Task 10: The bell

**Files:**
- Create: `frontend/services/notificationsService.ts`, `frontend/components/Topbar/NotificationBell.tsx`
- Modify: `frontend/middleware.ts`, `frontend/lib/postLoginRedirect.ts` if needed, `Topbar.tsx`, `Topbar/types.ts` (remove `NotificationItem`, `notifications`, `onNotificationClick`, and the unused `people` and `flower` icons), `posts/[postId]/page.tsx`

Decisions: The bell is also visible on phones. The number refreshes every 60 seconds while the window is visible, and on focus. Opening it lists the newest 20; clicking one marks it read and opens `/posts/<id>?workspace=<workspaceId>`; "Mark all as read". The post page reads `workspace`: if it differs from the active workspace and the user is a member, it switches first, then loads; otherwise it shows the "does not exist" text. Sign-in keeps the whole address: `middleware.ts` puts the query into `from` too; `frontend/lib/postLoginRedirect.ts` already decides where to go after sign-in and must accept that address, and only addresses inside the app.

- [ ] **Step 1:** Implement. **Step 2:** Type check, lint, build → no errors.
- [ ] **Step 3: In the browser** with two local test users in two workspaces: comment as one → the other sees 1 within a minute; click it while another workspace is active → the post opens; the same link from Mailpit, signed out → sign in → the post opens; `/signin?from=//example.com` does not leave the app.
- [ ] **Step 4:** Commit: `notifications: a real bell`

### Task 11: Final check

- [ ] **Step 1:** Run `test:safety`, `test:safety:db`, `test:posts`, `test:posts:db`, both builds, `npm test` in `frontend/` → all succeed.
- [ ] **Step 2:** As Client in the browser: `/posts` says that no posts were sent to them yet, without an error message.
- [ ] **Step 3: Ask the owner**, then run each of the five flows once with real AI (scratch, a template, ghostwriter, ideation chat, repurpose), add an image, and find each in `/posts` with its image. This is the design's "done when" for step 1. Report the cost.
- [ ] **Step 4:** Commit fixes. Report what was not tested.

## Calls made in this plan

1. Drafts may be up to 10,000 characters; only Approved needs 3,000 or fewer. Today longer text is cut off silently.
2. In step 1 a post is Draft or Approved. In review and Published exist, but only steps 2 and 4 can set them.
3. A plan item shows its post's status; the old item statuses (writing, ready …) are no longer shown.
4. Comment emails: one per post until the author has read it. Everyone who sees a post may comment.
5. The score works for handwritten posts too, and stays "out of 10" as today. Each check is a paid AI call, as now.
6. Uploaded images stay publicly readable by their long random address, as today. File storage is a point for going live.
