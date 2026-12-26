# Naplinc main app: posts, approval, kanban, calendar, publishing, settings

Date: 2026-12-26. Status: **approved by the owner on 2026-12-26 with three changes** (billing left out, default approvers as a setting, own statuses), worked in below.

## 1. Why

Naplinc can plan and write content, but the work stops there: a generated text cannot be approved, put on a board, given a date or posted. This plan completes that path:

**write → approve → schedule → post**, plus the settings that support it.

Model: Supergrow (reviewed 2026-12-26), with Naplinc's own rules where noted.

## 2. Scope

**In:** post and editor, approval (in the app and by email), kanban, calendar and publishing to personal LinkedIn profiles, all settings pages.

**Not now:**

| Left out | Why |
|---|---|
| Joining the carousel maker and visual builder to the app | Owner's decision; both keep running as they do today. A finished PDF or image can be uploaded to a post |
| Analytics | LinkedIn gives post analytics only to registered organizations |
| LinkedIn company pages | Need the permission `w_organization_social`, from the same restricted products |
| MCP | Owner's decision |
| Billing and payments | Owner's decision: a separate project. Its settings entry is hidden until then |
| X, Instagram, video, polls, @mentions, voice interviews, inspiration, Engage | Later |

**This would be a failure even if it works:** a post goes out that nobody approved, a post goes out twice, or a scheduled post silently does not go out.

## 3. What exists today

- **Editor:** `TextPostEditorPreviewView` has autosave, a LinkedIn preview (mobile, tablet, desktop), formatting, emoji and a quality score. Five writing flows open it. It saves into a *generation run*, not a post. "Add image" has tabs, but no image is stored with the text.
- **Content plan items** have statuses up to `PUBLISHED`; nothing moves them.
- **LinkedIn:** connecting a personal profile works and asks for the posting permission (`w_member_social`). Nothing posts. The access end date is stored but never checked.
- **Members:** invites, roles and deactivation work. Roles: Owner, Admin, Content Manager, Team Member, Client.
- **Brand kits:** the server can store them; there is no page.
- **Settings:** of 18 menu entries, 3 work (Workspace Profile, Members, Connected Accounts). The other 15 only show their name.
- **Notifications and language** in the top bar are fixed sample data.
- **Infrastructure:** Postgres, Redis with BullMQ, email (Mailpit in development).

### Must be fixed first

1. **`/api/users` is open to everyone.** Without login, `GET /api/users` returns every full user record, including password hashes and password-reset tokens, and `POST` creates users. Remove both routes, or limit them to system admins with safe fields.
2. **LinkedIn access tokens are stored as plain text.** Encrypt them before the app can post with them.
3. **Email cannot use a normal provider:** encryption is switched off in the mail setup (`ignoreTLS`). Make it configurable.
4. **`JWT_SECRET` falls back to a known word.** Refuse to start in production without a real one.

## 4. Approaches considered

**Where the post lives**

| Way | Trade-off |
|---|---|
| Extend the generation run | Least work, but hand-written posts have no run, and AI data mixes with publishing data |
| **A new `Post` record (chosen)** | One more model; every feature then builds on one thing |

**How scheduled posts go out**

| Way | Trade-off |
|---|---|
| One delayed Redis job per post | Exact to the second, but each date change must also change the job, and lost Redis data means lost posts |
| **The database holds the date; a worker looks every 30 seconds (chosen)** | Up to 30 seconds late; moving a post only changes its date, and nothing is lost on restart |

**Kanban columns**

| Way | Trade-off |
|---|---|
| Free columns without meaning | Flexible, but a card can sit in "Approved" without approval |
| One fixed list of statuses | Safe, but teams cannot model their own way of working |
| **Own statuses, each in one of four groups (chosen)** | Users name and add what they want; the group tells the app which rules apply |

## 5. Post and editor

### 5.1 The post

| Part | Content |
|---|---|
| Content | text (3,000 characters), media, LinkedIn profile it will go out on |
| State | status, board column, scheduled time, posted time, LinkedIn link, failure reason |
| Origin | hand-written, generation run, content plan item, repurpose session |
| People | author, last editor |
| Versions | a version at each approval request, restore, publish, and at most every 10 minutes while editing |
| Comments | on the post, with replies; can be marked as solved |
| History | who did what and when; cannot be edited |

**Media:** either 1–20 images or one PDF. Uploads accept 25 MB per file today; keep that. LinkedIn takes JPG, PNG and GIF, so WebP is converted to PNG. Images have a description field for blind readers. A PDF needs a title.

### 5.2 Statuses

Users create their own statuses. Each belongs to one **group**, and the group carries the rules:

| Group | Meaning | Default status | Examples users may add |
|---|---|---|---|
| Preparing | being written | **Draft** | Ideas, Design needed |
| Review | waits for approvers | **In review** | Internal review, Client review |
| Ready | may be scheduled and posted | **Approved** | Ready to post |
| Published | is on LinkedIn | **Published** | none; exactly one status |

A new workspace has these four. Every group keeps at least one status.

**Several review statuses are steps, in board order.** Example: Internal review, then Client review. Each has its own default approvers. When one step is approved, the post moves to the next and its approvers are asked; after the last it moves to the first Ready status.

Separate from the status, a post has a **publishing state**: none, scheduled, publishing, published, failed, needs check. It shows as a badge, so "Approved, Tue 9:00" needs no status of its own.

- "Changes requested" is a badge too: the post goes back to the first Preparing status and shows the comment.
- If the workspace does not require approval, a post can go from Preparing directly to Ready, be scheduled or be published.
- Changing only the date does not need new approval. Changing text, media or profile does, from the first review step.
- One place in the backend decides which change is allowed. Board, calendar, editor and email page all use it. It looks at the group, never at the name.

### 5.3 The editor

One page: `/posts/[id]`, built from the existing editor.

```
┌ ← Back   Post title            Saved ✓   Score 82   [Request approval] [Schedule ▾] ┐
├──────────────────────────────────────────────┬──────────────────────────────────────┤
│  Text                                        │  Preview | Comments (2) | History     │
│                                              │                                      │
│  [image] [image] [+ Add]                     │  LinkedIn preview                    │
│                                              │  phone / tablet / desktop            │
├──────────────────────────────────────────────┴──────────────────────────────────────┤
│ B  I  list  emoji  media  closing line             1,240 / 3,000     Profile: …  ▾   │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

- **"Write post"** in the sidebar: write by hand, generate with AI, repurpose a document or link, or upload several drafts (CSV or text files).
- **All five writing flows** end in this page. Opening a result creates its post once; opening it again shows the same post. Old generations get a post when opened.
- **Content plan:** each item gets "Write this post". The item shows the status of its post.
- **`/posts`:** list with search and filters for status, author, profile and date. Posts are archived, not deleted; an archived post can be deleted for good.
- **Two people at once:** if the post changed since it was opened, saving stops and shows both versions. No silent overwriting.
- The image tabs "AI" and "Unsplash" are hidden until they work.

### 5.4 Who may do what

| | Owner, Admin | Content Manager | Team Member | Client |
|---|---|---|---|---|
| See posts | all | all | all | only those sent to them, and posts on a profile they connected |
| Invite members | any role | Team Member, Client | no | no |
| Create and edit | all | all | own | no |
| Request approval | yes | yes | own | no |
| Approve, comment | when asked | when asked | when asked | when asked |
| Approve without reviewers (override) | yes | no | no | no |
| Schedule and publish | yes | yes | own, by the same approval rule | no |
| Workspace settings | yes | profiles, voice, brand kits, schedule | own account | own account |

These rules must also cover existing routes. Today, for example, any member, clients included, can change brand kits.

## 6. Approval

**Settings (Approvals page):**

- Approval required: yes or no. Off in a new workspace.
- **Default approvers for each review status:** members, **roles** (for example Content Manager or Client) and outside email addresses.
- Default deadline, and whether the writer may change the approvers of a post. On by default.

A named person or address must approve personally. For a role, **one** active person with that role is enough; all of them are asked. The author never counts. If nobody is left, the writer must pick someone.

**Request:** the default approvers are filled in; the writer can change them if allowed (1–10 per step), and add a note and a deadline. Changing the defaults later does not change open requests.

| | In Naplinc | By email |
|---|---|---|
| For | members | anyone, no account |
| Where | "Waiting for me", board card, the post | email with sender, note, start of the text and one button |
| Can do | approve, request changes, comment | the same, on `/review/<token>` |

Members also get the email, and either way counts.

**Rules**

1. **All** approvers of a step must approve (for a role: one person). The first "request changes" ends the round, needs a comment, and tells the writer.
2. A decision belongs to one version. New content means a new round, from the first review step.
3. While in review the content is locked. "Edit" cancels the round and tells the reviewers.
4. Editing an approved or scheduled post asks first, then returns it to the first Preparing status and takes it off the calendar. This applies only when approval is required.
5. The author cannot be their own reviewer. Owner and Admin can override with a reason; the history shows "approved without review".
6. The post that goes out is the approved version, taken from the version record.
7. Deadline: reminder one day before and at the deadline. A missed deadline **never** approves a post.

**Email link**

- One link per reviewer and round; random, stored only as a hash. Ends after 14 days, when the round ends, or when cancelled. The writer can send it again.
- Opening the page changes nothing. Approval needs a click there, because mail programs open links on their own.
- The page shows only this post, its media and this round's comments. No workspace data. Requests are limited per address.
- A forwarded link works for whoever has it. The history therefore says "approved with the link sent to anna@…", not "approved by Anna".

## 7. Kanban

`/board`. One column per status, by default **Draft, In review, Approved, Published** (last 30 days). Failed posts are red, at the top of their column.

A card shows the first lines, media picture, author, profile, date, reviewers' progress (1 of 2) and number of comments.

| Dragging to a status in | What happens |
|---|---|
| Preparing | moves; asks first if this ends a round or an approval |
| Review | opens the approval request, starting at the first step. Skipping a step is only for Owner and Admin, with a reason |
| Ready | after approval: free between Ready statuses. Without it: only the override, with reason |
| Published | not possible; use "Post now" |

**Statuses in settings ("Board & Statuses", Owner and Admin):** add, rename, colour, order inside a group, delete; at most 12.

- Deleting a status with posts asks which status of the same group takes them.
- A review status with open requests cannot be deleted, and its order cannot change, until they are finished or cancelled.
- The group of a status cannot be changed later.

Filters: author, profile, "waiting for me". Everything can also be done from the card's menu, by keyboard and on a phone. The board refreshes when the window is opened again and every 30 seconds.

## 8. Calendar and publishing

### 8.1 Calendar

`/calendar`, week and month.

- **Posting slots:** weekly times in the workspace's time zone (for example Mon, Wed, Fri 9:00). Free slots show as "+". "Add to next free slot" picks one.
- Any other time is possible too. Dragging changes the date; past times are refused.
- A side list holds approved posts without a date.
- Times are stored in UTC. A slot stays at 9:00 when summer time changes. Changing slots does not move scheduled posts.
- Two posts on one profile within an hour: a warning, no block.

### 8.2 Posting to LinkedIn

Uses the self-serve product "Share on LinkedIn". Upload media, create the post, store its id and link.

1. Every 30 seconds the worker takes posts whose time has come and marks them Publishing in one step, so two workers never take the same one.
2. It checks again: approved version (if required), profile connected, access valid.
3. LinkedIn is busy or down *before* the post is created: tries again after 1, 5 and 15 minutes, then Failed.
4. **The create request was sent but no answer came: Needs check, no new try.** The user looks at LinkedIn and picks "It is there" or "Post again". This prevents double posts.
5. The server was off: up to 60 minutes late it still posts; later it becomes Failed with "missed", and the user decides.
6. "Post now" goes the same way.

Technical: LinkedIn's text format needs certain characters escaped (`( ) [ ] { } @ # * _ ~ < > | \`), otherwise text can be lost. Hashtags must still work. The API version is a setting and is supported for about a year; today's default is `202604`.

### 8.3 Access ends after 60 days

LinkedIn renews access automatically only for approved partners.

- Connected Accounts shows "valid until …" and "Reconnect".
- Notice 7 days and 1 day before the end, listing the scheduled posts at risk.
- Scheduling after the end date shows a warning at that moment.
- Reconnecting keeps the profile and its posts.
- Disconnecting a profile with scheduled posts asks first and removes their date.

### 8.4 Notifications

A real bell in the top bar replaces the sample numbers. Email too, unless switched off.

| Event | Goes to |
|---|---|
| Approval requested, reminder, cancelled | reviewer |
| Approved, changes requested, new comment | author |
| Published | author |
| **Failed, Needs check, missed** | author, the person who scheduled it, Owner and Admins; the email cannot be switched off |
| Access ends soon | the person who connected it, Owner and Admins |

## 9. Settings

18 entries become 14: pages that would do the same thing are joined, three needed pages are new, and Billing is hidden.

| Page | Content |
|---|---|
| **Account** | |
| My Profile | name, photo; email shown |
| Preferences (with General) | light or dark, own time zone, date format |
| Security (with Applications) | change or set a password, linked Google and LinkedIn sign-in, sign out everywhere, delete account |
| Notifications | in the app and by email, per event |
| **Workspace** | |
| Workspace Profile, Members | work today; add the role explanation from 5.4 |
| Connected Accounts | add end date, reconnect, disconnect warning |
| **Approvals** (new) | approval required yes/no, default approvers per review status (members, roles, emails), default deadline, writer may change them; see section 6 |
| **Posting Schedule** (new) | workspace time zone, weekly slots |
| Board & Statuses | own statuses: add, rename, colour, order, delete; see section 7 |
| Writing Voice (joins Content DNA, Content Writing Style, LinkedIn Writing Styles, AI Voice Profiles) | several voices, one default: description, do and don't, sample posts. AI can write the description from at least 5 pasted posts; the user corrects it. Every generator uses the chosen voice |
| Brand Kits | several, one default: name, handle, photo, logo, colours, fonts, with a small preview |
| Language | language the AI writes in, with one-time change per post |
| **Closing Lines & Comments** (new, holds Auto Plug-Comments) | saved closing lines to insert; saved first comments |

Notes

- **LinkedIn does not give its past posts** to apps like ours, so voices start from pasted posts or posts published through Naplinc.
- **First comment:** LinkedIn's documentation lists a separate permission for comments (`w_member_social_feed`), which I could not confirm for our kind of app. Plan: after publishing, notify the user with the saved comment ready to copy. If a test shows our app may comment, it becomes automatic.
- **Brand kits** are stored and shown now; the builders use them when they are joined to the app.
- **Delete account** is refused while the user owns a workspace with other members.

## 10. Build order

Each step is usable and tested before the next starts.

| Step | Builds | Done when |
|---|---|---|
| **0. Safety** | the four fixes of section 3, one permission check per 5.4 | user data cannot be read without login; a client cannot change brand kits |
| **1. Post and editor** | post, the four default statuses, versions, media, comments, history, notifications (bell), `/posts`, all writing flows and plan items | text from each of the five flows, and a hand-written one, is found again in `/posts` with its image |
| **2. Approval** | requests, review steps, in-app and email review, Approvals page, "Waiting for me" | a post passes two review steps, one with a role and one with an outside email; editing it afterwards needs approval again |
| **3. Kanban** | board, Board & Statuses page | a workspace adds "Client review" and uses it; no drag can create a state that the rules forbid |
| **4. Calendar and publishing** | slots, calendar, worker, LinkedIn posting, access warnings, Posting Schedule page | a text, an image post, a multi-image post and a PDF reach a real profile on time; a cut connection never posts twice |
| **5. Settings** | the remaining pages | every menu entry works; no page only shows its name |

**Tests:** status and permission rules as plain functions with full tests. LinkedIn and email behind replaceable parts, so normal tests send nothing. The worker is tested with a false clock, two workers at once and a cut connection. Browser tests cover write → approve by email → schedule → published. **Real LinkedIn posts and paid AI calls only after asking the owner.**

**Needed from the owner**

- Before step 4: "Share on LinkedIn" and "Sign In with LinkedIn using OpenID Connect" active in the LinkedIn developer app, and a profile for test posts.
- Before real clients use email approval: an email provider and a domain. Development uses Mailpit.
- Before going live: file storage and hosting that keep running at all times. Uploads are on the local disk today.

## 11. Calls made

1. Approval is off for new workspaces, because a person working alone has no reviewer.
2. All named approvers must approve; for a role, one person is enough.
3. A missed deadline never approves.
4. Clients see only posts sent to them or on their own profile.
5. Own statuses belong to a group; the group sets the rules. Scheduled is a badge, not a default status.
6. A post more than 60 minutes late is not sent on its own.
7. Four voice pages become one.

## Sources

- [Share on LinkedIn](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin), [Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api), [Images](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/images-api), [Multi-image](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/multiimage-post-api), [Documents](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/documents-api), [Text format](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/little-text-format), [Comments](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/comments-api)
- [Access and permissions](https://learn.microsoft.com/en-us/linkedin/marketing/increasing-access), [App review](https://learn.microsoft.com/en-us/linkedin/marketing/community-management-app-review), [Tokens](https://learn.microsoft.com/en-us/linkedin/shared/authentication/programmatic-refresh-tokens)
- [Supergrow: how to approve content](https://help.supergrow.ai/en/articles/13369983-how-to-approve-content)
