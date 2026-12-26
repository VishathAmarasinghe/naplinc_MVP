# Step 0: Safety — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the security holes of the main app before posts, approval and publishing are built on it.

**Architecture:** Remove the open users API. Put secrets handling and mail options into small pure functions with tests. One permission table (`can(role, action)`) answers every "may this role do this"; an Express middleware applies it to the workspace routes before uploads or AI calls start.

**Tech Stack:** Express 4, TypeScript 5.3, Prisma 6, Postgres 16, nodemailer 6; tests are `*.spec.ts` files with `node:assert/strict`, run by `ts-node --transpile-only`, like the existing ones.

**Spec:** `docs/superpowers/specs/2026-12-26-naplinc-main-app-design.md`, sections 3, 5.4 and 10.

## Global Constraints

- No new npm packages.
- No test calls OpenAI, LinkedIn or a real mail server.
- Never print or commit values from `backend/.env`; new variables go into `backend/.env.example` with empty or example values.
- Roles stay `OWNER, ADMIN, CONTENT_MANAGER, TEAM_MEMBER, CLIENT`.
- Refusals answer `403 {"error":"Forbidden"}`, missing login `401`.
- Work on branch `main-app/step-0-safety`. All commands run in `backend/` unless noted.

## Review Focus

1. LinkedIn accounts connected before this change (tokens in plain text) must still work → Task 2.
2. The encryption key is changed or lost: a clear "reconnect LinkedIn", not a crash → Task 2.
3. A client uploads a large file: refused before it is written to disk → Task 4.
4. A workspace or person name with `<` or `&` in an email must show as text → Task 3.
5. Someone changes a pending invite to Admin instead of inviting as Admin → Task 5.

---

### Task 1: Close the users API

**Files:**
- Modify: `backend/src/app.ts` (remove the import and `app.use('/api/users', …)`)
- Delete: `backend/src/modules/users/`, `frontend/app/(dashboard)/user/`, `frontend/store/slices/user/`, `frontend/services/endpoints/user/`, and `frontend/services/types/user.types.ts` with their exports, after `grep` shows no other use. These are template pages no menu links to. Keep a type that the auth slice uses.
- Create: `backend/src/app.security.spec.ts`
- Modify: `backend/package.json`: script `test:safety`, extended by each task

**Interfaces:**
- Produces: `npm run test:safety`

- [ ] **Step 1: Write the failing test.** Start `app` on port 0 and use `fetch`:

```ts
assert.equal((await fetch(`${base}/api/users`)).status, 404);
assert.equal((await fetch(`${base}/api/users`, { method: 'POST' })).status, 404);
assert.equal((await fetch(`${base}/api/workspaces`)).status, 401);
assert.equal((await fetch(`${base}/health`)).status, 200);
```

- [ ] **Step 2:** Run `npm run test:safety`. Expected: FAIL, `/api/users` is not 404.
- [ ] **Step 3:** Remove the route, module and frontend files.
- [ ] **Step 4:** Run `npm run test:safety` → PASS; `npx tsc --noEmit` → no new errors. In `frontend/`: `npx tsc --noEmit && npm run build` → success.
- [ ] **Step 5:** Commit: `security: remove the open users API and its template pages`

### Task 2: Secrets

**Files:**
- Create: `backend/src/shared/security/secrets.ts`, `backend/src/shared/security/secrets.spec.ts`, `backend/src/modules/connectedAccounts/encryptStoredTokens.ts`
- Modify: `backend/src/shared/config/index.ts`, `backend/src/index.ts`, `backend/src/modules/connectedAccounts/connectedAccounts.service.ts`, `backend/src/modules/auth/auth.service.ts`, `backend/.env.example`

**Interfaces:**
- Produces:
  - `encryptSecret(plain: string, key: Buffer): string` → `v1:<iv>:<tag>:<data>`, base64 parts, AES-256-GCM, new 12-byte iv each time
  - `decryptSecret(stored: string, key: Buffer): string`; throws `SecretUnreadableError`
  - `isEncrypted(value: string): boolean` (starts with `v1:`)
  - `readEncryptionKey(env: NodeJS.ProcessEnv): Buffer`
  - `assertProductionSecrets(env: NodeJS.ProcessEnv): void`
  - `sha256(value: string): string`
  - `connectedAccountsService.getAccessToken(workspaceId: string, connectionId: string): Promise<string>`, used by publishing in step 4; an unreadable token throws `Error('RECONNECT_REQUIRED')`

Decisions: `TOKEN_ENCRYPTION_KEY` is 32 bytes in base64. In production, a missing key, a key of another length, a missing `JWT_SECRET`, or one shorter than 32 characters stops the start with a message that names the variable, never its value. In development a missing key is derived as SHA-256 of the JWT secret, so nothing new has to be set up.

- [ ] **Step 1: Write the failing tests**

```ts
const key = crypto.randomBytes(32);
const a = encryptSecret('token-ü', key);
assert.equal(decryptSecret(a, key), 'token-ü');
assert.notEqual(a, encryptSecret('token-ü', key));
assert.ok(!a.includes('token'));
assert.throws(() => decryptSecret(a, crypto.randomBytes(32)), SecretUnreadableError);
assert.throws(() => decryptSecret(a.slice(0, -4) + 'AAAA', key), SecretUnreadableError);
assert.throws(() => assertProductionSecrets({ NODE_ENV: 'production' }), /JWT_SECRET/);
assert.throws(() => assertProductionSecrets({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(32) }), /TOKEN_ENCRYPTION_KEY/);
assert.doesNotThrow(() => assertProductionSecrets({ NODE_ENV: 'development' }));
```

- [ ] **Step 2:** Run → FAIL, module not found.
- [ ] **Step 3:** Implement `secrets.ts`. Call `assertProductionSecrets(process.env)` as the first line of `index.ts` after the imports.
- [ ] **Step 4:** Encrypt `accessToken` and `refreshToken` in `upsertPersonalConnection`; add `getAccessToken`.
- [ ] **Step 5:** `encryptStoredTokens(db, key): Promise<number>` encrypts every row whose token is not `isEncrypted`, and returns the count. Run it in `index.ts` after the schema sync. Test with a fake `db` of one plain and one encrypted row: returns 1, then 0 on the second run, and the plain token is readable with `decryptSecret`.
- [ ] **Step 6:** Password reset: store `sha256(token)` in `resetToken`, look it up by `sha256(token)`. The email still carries the plain token. Links sent before this change stop working, which is wanted.
- [ ] **Step 7:** Run `npm run test:safety` → PASS. By hand with Mailpit: forgot password → link → new password works; the same link a second time is refused.
- [ ] **Step 8:** Commit: `security: encrypt LinkedIn tokens, hash reset tokens, require real secrets in production`

### Task 3: Email through a real provider

**Files:**
- Create: `backend/src/shared/mail/mailOptions.ts`, `backend/src/shared/mail/mailOptions.spec.ts`
- Modify: `backend/src/shared/mail/index.ts`, `backend/src/shared/config/index.ts`, `backend/.env.example`, the invite email in `workspaces.service.ts`

**Interfaces:**
- Produces: `buildMailOptions(mail: { host: string; port: number; user?: string; pass?: string; security?: string }): SMTPTransport.Options` and `escapeHtml(value: string): string`

`SMTP_SECURITY` is `none`, `starttls` or `tls`. Without it: `none` for `localhost`, `127.0.0.1` and `mailpit`; otherwise `tls` on port 465 and `starttls` on every other port. An unknown value throws.

- [ ] **Step 1: Write the failing tests**

```ts
const at = (host: string, port: number, security?: string) => buildMailOptions({ host, port, security });
assert.equal(at('localhost', 1025).ignoreTLS, true);
assert.equal(at('smtp.example.com', 587).requireTLS, true);
assert.equal(at('smtp.example.com', 587).ignoreTLS, false);
assert.equal(at('smtp.example.com', 465).secure, true);
assert.throws(() => at('smtp.example.com', 587, 'maybe'), /SMTP_SECURITY/);
assert.equal(escapeHtml(`<b>"Tom" & 'Jo'</b>`), '&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jo&#39;&lt;/b&gt;');
```

- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement both; build the transporter from `buildMailOptions`; use `escapeHtml` for every name placed in an email.
- [ ] **Step 4:** Run → PASS. By hand: an invite from a workspace named `A & <B>` shows that name in Mailpit.
- [ ] **Step 5:** Commit: `mail: encrypted connection for real providers, escape names`

### Task 4: One permission table

**Files:**
- Create: `backend/src/modules/workspaces/permissions.ts`, `permissions.spec.ts`, `requireAction.ts`, `requireAction.db.spec.ts` (same folder)
- Modify: `workspaces.routes.ts`, `workspaceBrandKits.routes.ts`, `connectedAccounts.service.ts`, `connectedAccounts.controller.ts`, `backend/package.json`

**Interfaces:**
- Produces:
  - `type WorkspaceAction = 'workspace.read' | 'content.create' | 'brandKits.manage' | 'connections.manage' | 'members.invite' | 'members.manage' | 'workspace.manage'`
  - `can(role: WorkspaceMemberRole, action: WorkspaceAction): boolean`
  - `requireAction(action: WorkspaceAction): RequestHandler`; reads `req.params.workspaceId`, sets `req.workspaceRole`

| Action | Owner | Admin | Content Manager | Team Member | Client |
|---|---|---|---|---|---|
| workspace.read | ✓ | ✓ | ✓ | ✓ | ✓ |
| content.create | ✓ | ✓ | ✓ | ✓ | – |
| brandKits.manage | ✓ | ✓ | ✓ | – | – |
| connections.manage | ✓ | ✓ | ✓ | – | – |
| members.invite | ✓ | ✓ | ✓ | – | – |
| members.manage | ✓ | ✓ | – | – | – |
| workspace.manage | ✓ | ✓ | – | – | – |

Step 1 of the design adds the post actions here. Connecting one's own profile as Team Member or Client comes with step 4. Deleting a workspace keeps its present, stricter rule.

Routes:
- `content.create`: ghostwriter, ideation-chat, post-generation-runs, content-plans, content-repurpose, canvas-projects, canvas-templates (all methods, because these are working areas), and `POST uploads`. It stands **before** `workspaceAssetUploadMiddleware`.
- `workspace.read`: `GET members`, `GET uploads`, `GET brand-kits`
- `brandKits.manage`: `POST`, `PATCH`, `DELETE brand-kits`

The access checks inside the services stay as a second lock.

- [ ] **Step 1:** Write `permissions.spec.ts`: the table above as data, all 35 combinations compared with `can()`. Run → FAIL.
- [ ] **Step 2:** Implement `permissions.ts`. Run → PASS.
- [ ] **Step 3:** Write `requireAction.db.spec.ts` for the local Postgres; script `test:safety:db`. It refuses to run unless the database host is `localhost` or `127.0.0.1`. It creates a workspace with one user per role, calls the real `app` with tokens from `authService.generateToken`, and deletes what it made in `finally`:

| Request | Client | Team Member | Content Manager |
|---|---|---|---|
| `GET brand-kits` | 200 | 200 | 200 |
| `POST brand-kits` with `{}` | 403 | 403 | 400 |
| `POST post-generation-runs` with `{}` | 403 | not called | not called |
| `GET content-plans` | 403 | 200 | 200 |
| `POST uploads`, 1 MB PNG | 403, and the number of files in `uploads/workspaces` is unchanged | not called | not called |

Also: a user of another workspace gets 403 for `GET brand-kits`.

- [ ] **Step 4:** Run `npm run test:safety:db` → FAIL (a client gets 400 for brand-kits).
- [ ] **Step 5:** Implement `requireAction` and add it to the routes. Replace the role lists in `connectedAccounts` with `can(role, 'connections.manage')`.
- [ ] **Step 6:** Run both scripts → PASS.
- [ ] **Step 7:** Commit: `permissions: one table for all workspace roles, enforced on the routes`

### Task 5: Nobody hands out more rights than they have

Today a Content Manager can invite an Admin and so gain full control.

**Files:**
- Modify: `permissions.ts`, `permissions.spec.ts`, `requireAction.db.spec.ts`, `workspaces.service.ts` (`createInvite`, `updateMemberOrInviteRole`), `frontend/components/settings/members/InviteMembersSection.tsx`, `MembersPage.tsx`

**Interfaces:**
- Produces: `assignableRoles(actor: WorkspaceMemberRole): WorkspaceMemberRole[]`

| Actor | May give |
|---|---|
| Owner, Admin | Admin, Content Manager, Team Member, Client |
| Content Manager | Team Member, Client |
| Team Member, Client | nothing |

- [ ] **Step 1:** Test the table in `permissions.spec.ts`. In the database test: a Content Manager invites as `Admin` → 403 and no invite row; the same user changes a pending invite to `Admin` → 403 and the role is unchanged. Stub nothing; use Mailpit's local address. Run → FAIL.
- [ ] **Step 2:** Implement `assignableRoles`; check it in both service methods.
- [ ] **Step 3:** The role choice in the members page lists only what the user may give.
- [ ] **Step 4:** Run both scripts → PASS; `npx tsc --noEmit` in `frontend/` → no errors.
- [ ] **Step 5:** Commit: `permissions: roles can only give roles below or equal to their own`

### Task 6: Honest top bar and final check

**Files:**
- Modify: `frontend/app/layout-wrapper.tsx`: remove `NOTIFICATIONS` and `LANGUAGES` and their two props

- [ ] **Step 1:** Remove the sample data. The top bar already hides both when nothing is passed. The real bell comes in step 1.
- [ ] **Step 2:** Run `npm run test:safety`, `npm run test:safety:db`, `npm run build` in `backend/`, and `npm run build` in `frontend/` → all succeed.
- [ ] **Step 3:** In the browser: sign in as owner; generate-post page, brand kit list, members and connected accounts open as before. Do not start a generation (paid).
- [ ] **Step 4:** Commit: `top bar: remove sample notifications and languages`

## For the owner, after this step

If this backend was ever reachable from the internet: set a new `JWT_SECRET` (everyone signs in again) and ask users to set new passwords, because the open users API gave out password hashes.
