# Post Generation — Popular Post Formats (Templates) Spec

**Purpose:** Product and UX specification for the five **Popular post formats** on the Post Generation hub. Implementation is **one template at a time**; this document is the single source of truth for user inputs, UI layout, API intake, and navigation after generation.

**Related:**

- Hub cards: `frontend/components/contentCreation/PostGenerationView.tsx`
- Reference flow (form → agents → editor): `frontend/components/contentCreation/TextPostGenerationView.tsx`
- Post pipeline: `POST /workspaces/:workspaceId/post-generation-runs/stream`
- Editor destination: `frontend/components/contentCreation/TextPostEditorPreviewView.tsx`
- Content styles enum: `backend/src/modules/postGeneration/postGeneration.constants.ts`

---

## 1. Scope

### In scope

- Dedicated route per template (existing slugs under `/content-creation/post-generation/…`)
- Template-specific **intake form** (required + optional fields)
- Reuse **shared post settings** where it makes sense (tone, length, audience)
- Generation via existing **text post stream** (`TextPostAgentPipelineView`)
- On success → **immersive editor / preview** (`TextPostEditorPreviewView`), same as from-scratch

### Out of scope (this phase)

- Carousel / image posts
- Auto-publish to LinkedIn
- Multi-turn editing inside the template form (use **Ideation Chat** instead)

---

## 2. Implementation order

| Order | Template ID       | Route slug          | Status   |
|-------|-------------------|---------------------|----------|
| **1** | `book-learnings`  | `book-learnings`    | Implemented |
| **2** | `recent-learning` | `recent-learning`   | Implemented |
| 3     | `tool-love`       | `tool-love`         | Implemented |
| 4     | `recent-struggle` | `recent-struggle`   | Implemented |
| 5     | `tips-topic`      | `tips-topic`        | Implemented |

---

## 3. Shared user journey (all templates)

```text
Hub card click
    → Template page (phase: form)
    → User fills template fields + optional settings
    → [Generate post] (disabled until required fields valid)
    → phase: agents — TextPostAgentPipelineView (fullscreen, ?editor=1)
    → Stream completes (event: done)
    → TextPostEditorPreviewView (write + LinkedIn preview, autosave, quality review)
```

### UI phases

| Phase    | Component                    | Chrome                         |
|----------|------------------------------|--------------------------------|
| `form`   | `PostTemplateGenerationView` | Breadcrumbs + page title       |
| `agents` | `TextPostAgentPipelineView`  | Immersive (hide sidebar/header)|
| `preview`| `TextPostEditorPreviewView`  | Immersive (same as agents done)|

Match from-scratch behavior in `TextPostGenerationView`: set `LayoutChrome.hideChrome` when not on `form`; sync `?editor=1` on the URL during agents/preview.

### Completion → editor (required behavior)

When the stream emits `type: 'done'`:

1. `TextPostAgentPipelineView` already swaps to `TextPostEditorPreviewView` with:
   - `runId` from the event
   - `initialPostText` = `final.postText`
   - `validation` from the event
2. User can edit, check score, open ideation chat (if linked later), schedule/publish.
3. **Back** from editor returns to the **template form** (not the hub), with optional restore of last inputs from the saved run `intake` (same pattern as `deriveFormDefaultsFromSavedRun` for scratch).

### Persisted run metadata

Each run `intake` JSON should include (for history + reopen):

```json
{
  "source": "post_template",
  "templateId": "book-learnings",
  "contentStyle": "story_lesson",
  "tone": "professional",
  "length": "medium",
  "audience": ["Founders"],
  "...templateSpecificFields": {}
}
```

`source` + `templateId` distinguish template runs from `from-scratch`, `conversation`, `ghostwriter`, etc.

---

## 4. Shared form layout (all templates)

### Page shell

- **Breadcrumbs:** Home → Post Generation → `{Template title}`
- **Hero (left-aligned):**
  - Title: template name (e.g. “Share Your Learnings From A Book”)
  - Subtitle: one line on what this format is good for
- **Layout (lg+):** Two columns
  - **Left (~58%):** Template-specific fields (primary story)
  - **Right (~42%):** Shared settings card + primary CTA
- **Layout (xs–md):** Single column — template fields, then settings, then CTA

### Shared settings card (reuse from-scratch controls)

| Field            | Control              | Required | Default        | Notes                                      |
|------------------|----------------------|----------|----------------|--------------------------------------------|
| Tone of voice    | Select / chips       | Yes      | `professional` | Same options as `textPostConstants.ts`   |
| Post length      | Toggle or select     | No       | `medium`       | short / medium / long                      |
| Audience         | Preset chips + custom| No       | empty          | Same chips as from-scratch                 |

Do **not** expose raw `contentStyle` in the UI — set it per template (see §5).

### Primary CTA

- Label: **Generate post**
- Icon: sparkles (consistent with from-scratch)
- Disabled when: no workspace, or any **required** template field is empty
- Loading: only after click (transition to agents phase; no double-submit)

### Secondary actions

- **Back to Post Generation** (link or button) → hub
- Optional later: **Recent runs** panel filtered by `templateId` (reuse `PostGenerationHistoryPanel`)

---

## 5. Template catalog — inputs, UI, generation mapping

### 5.1 Share your learnings from a book (`book-learnings`) — **Build first**

**User promise:** Turn book insights into a structured LinkedIn post (takeaways, not a summary essay).

#### Required inputs

| Field ID           | Label              | Control   | Validation                          | Maps to                          |
|--------------------|--------------------|-----------|-------------------------------------|----------------------------------|
| `bookTitle`        | Book title         | TextField | 2–120 chars                         | `mustInclude` + topic context    |
| `author`           | Author             | TextField | 2–80 chars                          | `mustInclude`                    |
| `keyTakeaways`     | Key takeaways      | Textarea  | 40–2000 chars, min 2 distinct ideas | Primary `topic` / body for brief |

#### Optional inputs

| Field ID           | Label              | Control   | Validation / notes                    |
|--------------------|--------------------|-----------|---------------------------------------|
| `whoItsFor`        | Who is this for?   | TextField | e.g. “Product leaders new to AI”      |
| `favoriteQuote`    | Favorite quote     | TextField | Optional; if set → `mustInclude`      |
| `personalAngle`    | Your angle         | Textarea  | Why you recommend it / how you applied|
| `cta`              | Call to action     | TextField | Optional explicit CTA                 |

#### UI notes

- **Key takeaways** textarea: placeholder with bullet example (3 lessons, each 1–2 lines).
- Show helper text: “Aim for 2–5 takeaways; we’ll shape them into a scannable post.”
- Small inline **example card** (collapsible): “Atomic Habits — identity-based habits…” 

#### Generation mapping

| Intake field      | Value                                                                 |
|-------------------|-----------------------------------------------------------------------|
| `contentStyle`    | `story_lesson`                                                        |
| `goal`            | `authority` (inferred if omitted)                                     |
| `topic` (composed)| Multi-line string built from book + takeaways + angle (see §6)        |
| `mustInclude`     | `[bookTitle, author, favoriteQuote?].filter(Boolean)`                 |

#### Expected post shape (for prompts)

1. Hook tied to a relatable problem  
2. Brief context (book + why it matters)  
3. 2–5 takeaway bullets or short paragraphs  
4. Personal application (if `personalAngle` provided)  
5. Soft CTA (comment, follow, or user `cta`)

---

### 5.2 Share your recent learning (`recent-learning`)

**User promise:** Convert something you recently learned into a post.

#### Required inputs

| Field ID           | Label                 | Control   | Validation        |
|--------------------|-----------------------|-----------|-------------------|
| `whatYouLearned`   | What did you learn?   | Textarea  | 30–1500 chars     |
| `howYouLearnedIt`  | How did you learn it? | TextField | 5–200 chars       |

Examples for placeholder: course, mistake, mentor conversation, project.

#### Optional inputs

| Field ID           | Label                 | Control   |
|--------------------|-----------------------|-----------|
| `whyItMatters`     | Why it matters        | Textarea  |
| `adviceForReader`  | Advice for others     | Textarea  |

#### Generation mapping

| Field           | Value              |
|-----------------|--------------------|
| `contentStyle`  | `story_lesson`     |
| `goal`          | `engagement`       |
| `topic`         | Composed narrative |

---

### 5.3 Share a tool you love (`tool-love`)

**User promise:** Explain why a tool is useful and how you use it.

#### Required inputs

| Field ID           | Label              | Control   | Validation        |
|--------------------|--------------------|-----------|-------------------|
| `toolName`         | Tool name          | TextField | 2–80 chars        |
| `whatItDoes`       | What it does       | Textarea  | 20–500 chars      |
| `howYouUseIt`      | How you use it     | Textarea  | 30–1000 chars     |

#### Optional inputs

| Field ID           | Label              | Control   |
|--------------------|--------------------|-----------|
| `whoShouldTryIt`   | Who should try it  | TextField |
| `limitation`       | Honest limitation  | TextField |
| `cta`              | Call to action     | TextField |

#### Generation mapping

| Field           | Value                |
|-----------------|----------------------|
| `contentStyle`  | `listicle` or `hook_insight_cta` (prefer `listicle` for feature bullets) |
| `goal`          | `engagement`         |
| `mustInclude`   | `[toolName]`         |

---

### 5.4 Share a recent struggle (`recent-struggle`)

**User promise:** Turn a challenge or failure into a storytelling post.

#### Required inputs

| Field ID           | Label              | Control   | Validation        |
|--------------------|--------------------|-----------|-------------------|
| `struggle`         | What went wrong?   | Textarea  | 40–1500 chars     |
| `whatYouLearned`   | What you learned   | Textarea  | 30–1000 chars     |

#### Optional inputs

| Field ID           | Label              | Control   |
|--------------------|--------------------|-----------|
| `beforeAfter`      | Before / after     | Textarea  |
| `advice`           | Advice for others  | Textarea  |

#### Generation mapping

| Field           | Value              |
|-----------------|--------------------|
| `contentStyle`  | `story_lesson`     |
| `goal`          | `community`        |
| `tone` default  | `reflective` or `candid` (UI suggestion, user can override) |

---

### 5.5 Share tips on a topic (`tips-topic`)

**User promise:** Value-driven tips on a topic of interest.

#### Required inputs

| Field ID           | Label              | Control   | Validation        |
|--------------------|--------------------|-----------|-------------------|
| `topic`            | Topic              | TextField | 3–120 chars       |
| `tips`             | Your tips          | Textarea  | 50–2000 chars     |

Tips placeholder: numbered list, one tip per line (min 3 tips).

#### Optional inputs

| Field ID           | Label              | Control   |
|--------------------|--------------------|-----------|
| `audienceLevel`    | Audience level     | Select: Beginner / Intermediate / Advanced |
| `mistakeToAvoid`   | Common mistake     | TextField |

#### Generation mapping

| Field           | Value              |
|-----------------|--------------------|
| `contentStyle`  | `listicle`         |
| `goal`          | `authority`        |
| `topic`         | User `topic` field |

---

## 6. Composed `topic` string (API)

The stream endpoint expects a canonical `topic` (and/or `idea`) string. Template forms should **compose** one structured block for the brief agent — not rely on the user to write it.

**Example — book learnings:**

```text
Format: Book learnings post

Book: "{bookTitle}" by {author}
Audience: {whoItsFor || "Professional audience on LinkedIn"}
Key takeaways:
{keyTakeaways}

Personal angle: {personalAngle || "N/A"}
Quote to include: {favoriteQuote || "N/A"}
```

Other templates follow the same pattern: labeled sections the writer agent can parse.

Frontend builder: `buildBookLearningsPostPayload(form) → TextPostGenerationPayload` (one file per template or a registry).

---

## 7. Routes and files (implementation checklist)

| Template          | Path                                                        | Page file (to create)                                      |
|-------------------|-------------------------------------------------------------|------------------------------------------------------------|
| book-learnings    | `/content-creation/post-generation/book-learnings`          | `app/.../post-generation/book-learnings/page.tsx`          |
| recent-learning   | `/content-creation/post-generation/recent-learning`         | `app/.../post-generation/recent-learning/page.tsx`         |
| tool-love         | `/content-creation/post-generation/tool-love`               | `app/.../post-generation/tool-love/page.tsx`               |
| recent-struggle   | `/content-creation/post-generation/recent-struggle`         | `app/.../post-generation/recent-struggle/page.tsx`         |
| tips-topic        | `/content-creation/post-generation/tips-topic`              | `app/.../post-generation/tips-topic/page.tsx`              |

Replace generic `[methodId]` placeholder for these slugs as each template ships.

**Suggested shared components:**

```text
frontend/components/contentCreation/postTemplates/
  PostTemplateGenerationView.tsx      # phase router (form | agents | preview)
  PostTemplateFormLayout.tsx          # shell + shared settings
  bookLearnings/
    BookLearningsForm.tsx
    bookLearningsPayload.ts
  … (per template)
```

---

## 8. Backend / intake (follow-up)

Current parser: `parseTextPostIntakeBody` — requires `idea` or `topic` + `tone`.

**Phase 1 (minimal):** Frontend sends composed `topic` + `tone` + `contentStyle` + template fields duplicated in intake for persistence. No backend schema change required.

**Phase 2 (recommended):**

- Extend `TextPostIntakeRaw` with optional `source`, `templateId`, `templateFields`
- Relax validation when `source === 'post_template'` and composed topic is present
- Brief agent system prompt addendum per `templateId`

---

## 9. Acceptance criteria (per template)

- [ ] Route loads with correct title and breadcrumbs  
- [ ] Required fields enforce validation; CTA disabled until valid  
- [ ] Generate opens fullscreen agent pipeline with correct payload  
- [ ] On `done`, user lands in `TextPostEditorPreviewView` without extra clicks  
- [ ] Run appears in history with correct snippet  
- [ ] Back from editor returns to template form  
- [ ] `intake` on run records `source: post_template` and `templateId`  

---

## 10. Open decisions

| Topic | Recommendation |
|-------|----------------|
| History on template page | v1: omit; v2: filter history by `templateId` |
| Quality review after template | Yes — same as from-scratch (already on editor) |
| Templates vs scratch `contentStyle` | Hidden; fixed per template |
| Tips input format | Plain textarea with “one tip per line”; optional v2 numbered fields |

---

## 11. Next step

**Implement template 1 only:** `book-learnings` per §5.1 and §7. Review in product, then proceed to `recent-learning`.
