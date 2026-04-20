# Text-Only LinkedIn Post Generation — Minimal Inputs And LangGraph Design

**Document Purpose:** Define a production-oriented, **minimal-input** workflow where the user describes what they need, **tone of voice**, and **content style**, and a **text-only** LangGraph pipeline analyzes intent and produces LinkedIn-ready copy. This document is the authoritative spec for Phase 1 before any visual or canvas work.

**Related Document:** [AGENTIC_LINKEDIN_POST_GENERATION_PLAN.md](./AGENTIC_LINKEDIN_POST_GENERATION_PLAN.md) (full product scope including visuals).

**Stack Assumptions:** Node/TypeScript backend, React/Next.js frontend, **LangGraph** for orchestration, **LangChain** (or native SDK adapters) for models, prompts, and structured output parsing.

---

## 1. Scope And Principles

### 1.1 In Scope

- User provides a **small, fixed set of fields** plus free text for the post topic.
- Backend runs a **text-only graph**: normalize inputs → produce an internal brief → write the post → validate and optionally self-correct.
- **Streaming** partial results to the UI where useful (brief summary, then draft, then final).
- **Persistence** of each run and step outputs for audit, replay, and future “voice” training.

### 1.2 Out Of Scope (This Phase)

- Image, carousel, grid layout, or HTML canvas.
- Auto-publishing to LinkedIn.
- Long-running multi-turn creative workshops unless we explicitly add a Human-In-The-Loop (HITL) interrupt (optional extension below).

### 1.3 Design Principles

1. **Minimal user burden** — Few required fields; smart defaults; optional “advanced” collapsed section.
2. **Structured agent boundaries** — Every graph node accepts and returns **validated JSON** (Zod / JSON Schema). No unstructured blobs crossing node boundaries except the final `post_text` string.
3. **Single source of truth for voice** — User-selected tone and style are **hard constraints** in the writer system prompt and in the brief schema.
4. **Fail closed** — If validation fails after repair attempts, return a clear error and partial artifacts, not silent garbage.

---

## 2. What We Need From The User (Minimalistic)

### 2.1 Required Fields (Minimum Viable Input)

| Field | Type | Description |
|--------|------|-------------|
| **Topic / intent** | `string` (free text) | What the post should be about: product launch, lesson learned, hiring, opinion, event recap, etc. One paragraph is enough. |
| **Tone of voice** | `enum` | Controls emotional register and formality (see Section 2.3). |
| **Content style** | `enum` | Controls structure and rhetorical pattern (see Section 2.4). |

That is the **true minimum**: three inputs. Everything else is optional or derived by the agent.

### 2.2 Optional Fields (Recommended, Not Required)

| Field | Type | Description |
|--------|------|-------------|
| **Audience** | `string` | Who should feel spoken to (e.g., “B2B SaaS founders in EU”). If omitted, agent infers from topic and workspace profile later. |
| **Goal** | `enum` | `engagement` \| `authority` \| `lead_gen` \| `hiring` \| `announcement` \| `community`. If omitted, agent infers and records `assumed_goal`. |
| **Length preference** | `enum` | `short` \| `medium` \| `long`. If omitted, default `medium`. |
| **Language** | `string` (BCP 47) | e.g., `en-GB`. If omitted, use workspace or browser locale. |
| **Must-include** | `string[]` | Facts, names, metrics, links the post must mention. |
| **Must-avoid** | `string[]` | Competitor names, claims legal does not allow, phrases to avoid. |
| **CTA** | `string` | Explicit call to action. If omitted, writer proposes one aligned to inferred goal. |
| **Emoji policy** | `enum` | `none` \| `minimal` \| `normal`. Default `minimal` for professional positioning. |
| **Hashtag policy** | `enum` | `none` \| `few` \| `normal`. Default `few` (LinkedIn reads cleaner with 3–5 or none). |

### 2.3 Tone Of Voice — Product Enum (Dropdown + Extensions)

The **default UI** matches the workspace “Tone of voice” control: **one primary tone** per run. Store the machine **`value`** in `intake.tone`; show **`label`** (including emoji) in the product.

#### 2.3.1 Canonical Dropdown (14 Options)

These are the **authoritative** labels for the main selector (“Select your Tone of Voice”).

| Value | User-facing label (UI) | Guidance for models |
|--------|------------------------|---------------------|
| `excited` | 😃 Excited | High positive energy, momentum, celebration; keep claims credible for B2B. |
| `professional` | 💼 Professional | Clear, respectful, confident; minimal slang; contractions optional. |
| `encouraging` | 🌟 Encouraging | Supportive, lifts the reader, optimistic without sounding hollow. |
| `funny` | 😁 Funny | Light wit or playful observations; avoid cruelty, politics-as-punchline, or divisive jokes. |
| `dramatic` | 🎭 Dramatic | Stakes, contrast, rhetorical build; still appropriate for LinkedIn (no soap opera). |
| `candid` | 📷 Candid | Plain-spoken, honest, slightly informal; feels like a real person, not a press release. |
| `casual` | 😎 Casual | Relaxed phrasing, conversational; not sloppy—still coherent and skimmable. |
| `convincing` | 🗣️ Convincing | Persuasive logic, proof hints, confident framing; avoid manipulation or false urgency. |
| `urgent` | ⏰ Urgent | Time-bound, “act now” energy where the topic supports it; do not fake deadlines. |
| `engaging` | 🤩 Engaging | Hooks, questions, rhythm that invite comments; avoid clickbait emptiness. |
| `creative` | 🎨 Creative | Fresh angles, metaphors, or reframes; stay on-topic and clear. |
| `worried` | 😨 Worried | Concerned but constructive; acknowledge risk without fear-mongering. |
| `passionate` | 🔥 Passionate | Strong conviction and care; controlled intensity, not ALL CAPS spam. |
| `informative` | 📚 Informative | Teach clearly: definitions, steps, takeaways; calm expert voice. |

#### 2.3.2 Extended Tones (Optional In UI Or “More Tones”)

Useful for richer product surfaces, A/B prompts, or advanced drawer—same schema as `intake.tone`.

| Value | User-facing label (UI) | Guidance for models |
|--------|------------------------|---------------------|
| `grateful` | 🙏 Grateful | Thankful, humble credit to people or community; warm close. |
| `thoughtful` | 💡 Thoughtful | Measured, nuanced, acknowledges tradeoffs and second-order effects. |
| `empathetic` | 🤝 Empathetic | Reader-centered, validates context before advice or CTA. |
| `inspirational` | 🚀 Inspirational | Aspirational lift without cliché stacking; grounded in the topic. |
| `direct` | 🎯 Direct | Short sentences, strong verbs, minimal filler; gets to the point fast. |
| `curious` | 🧐 Curious | Exploratory questions, “what if,” invites dialogue; not faux-naive. |
| `authoritative` | 🛡️ Authoritative | Expert stance, crisp definitions, decisive recommendations where appropriate. |
| `humble` | 🙌 Humble | Modest confidence, admits limits, invites collaboration. |

**Additional optional tones** (same `intake.tone` enum if you want a larger “More” list):

| Value | User-facing label (UI) | Guidance for models |
|--------|------------------------|---------------------|
| `analytical` | 📊 Analytical | Data- and logic-forward; explicit reasoning, caveats, and implications. |
| `reflective` | 🪞 Reflective | Looks back on experience, lessons, and what changed; slower pacing. |
| `diplomatic` | ⚖️ Diplomatic | Balanced wording, acknowledges multiple sides; de-escalates conflict. |
| `optimistic` | ☀️ Optimistic | Forward-looking positivity without hype; pairs well with change narratives. |
| `warm` | 🤗 Warm | Friendly and human; lighter than `empathetic`, less formal than `encouraging`. |

#### 2.3.3 Legacy / Narrative Aliases (Migration)

If older runs or code used a **smaller** tone set, map or support these values for backward compatibility:

| Value | User-facing label | Notes |
|--------|-------------------|--------|
| `warm_professional` | Warm Professional | Prefer `encouraging` or `empathetic` for new UI; keep enum if stored runs exist. |
| `storytelling` | Storytelling | Narrative arc and reflective close; overlaps **content style** `story_lesson`—tone still sets *voice*, style sets *shape*. |

**Rules**

- User picks **one** primary `tone` per generation. (Future: optional secondary blend in advanced settings.)
- **Emoji in labels** is for UX only; **emoji policy** (`intake.emojiPolicy`) still governs whether emojis appear **inside generated post text**, not in the tone selector.
- Implementations should **reject unknown** `tone` values at `normalize_intake` with `400` unless you explicitly allow a superset API.

### 2.4 Content Style — Suggested Enum

| Value | User-facing label | Typical structure |
|--------|-------------------|-------------------|
| `hook_insight_cta` | Hook → Insight → CTA | Strong first line, 3–6 short paragraphs, CTA end. |
| `listicle` | Key Takeaways | Numbered or bulleted list, optional summary line. |
| `story_lesson` | Story → Lesson | Setup, tension, resolution, explicit lesson. |
| `framework` | Simple Framework | Named steps or pillars (3 is ideal on LinkedIn). |
| `hot_take` | Perspective / Take | Clear thesis, supporting points, respectful disagreement. |
| `announcement` | Announcement | What, why now, what changes for reader, link placeholder if needed. |

### 2.5 What The Agent Derives (Not Asked Up Front)

To stay minimal, the graph **infers and documents** internally:

- Primary audience (with `confidence`: `high` \| `medium` \| `low`).
- Angle and hook direction.
- Assumptions when information is missing (`assumptions[]`).
- Suggested CTA if user did not supply one.
- Sensitivity flags (e.g., medical, financial, employment claims) for moderation routing.

---

## 3. Text-Only LangGraph — High-Level Design

### 3.1 Why More Than One Node

A **single** mega-prompt can work for prototypes. For production, split responsibilities so each step is **testable**, **retryable**, and **cheaper to tune**:

1. **Normalize** — Deterministic: trim inputs, defaults, locale, policy flags. No LLM.
2. **Brief** — One LLM call: turn user minimal inputs into a **structured brief** the writer must follow.
3. **Write** — One LLM call: generate `post_text` (and optional variants) from brief + policies.
4. **Validate / repair** — Deterministic checks + optional small LLM “repair” pass if checks fail.

This yields a **lean graph** with **two LLM nodes** and strong guardrails.

### 3.2 Graph Topology

```text
START
  → normalize_intake          (code)
  → build_brief              (LLM: BriefAgent)
  → [optional] hitl_gate       (code + interrupt if product enables questions)
  → write_post                 (LLM: WriterAgent)
  → validate_post              (code; optional LLM repair sub-routine)
  → persist_artifacts          (code)
END
```

**Branching (minimal):**

- If `validate_post` fails beyond repair budget → terminal `FAILED` with `issues[]` and still save brief + last draft for debugging.
- Optional `hitl_gate` is **off by default** for “minimalistic” UX; enable when you want 0–2 clarifying questions for high-stakes workspaces.

### 3.3 State Shape (TypeScript Pseudotype)

```ts
type TextOnlyRunState = {
  runId: string;
  workspaceId: string;
  userId: string;

  /** Raw user submission after HTTP validation */
  intake: {
    topic: string;
    tone: ToneEnum;
    contentStyle: ContentStyleEnum;
    audience?: string;
    goal?: GoalEnum;
    length?: "short" | "medium" | "long";
    locale?: string;
    mustInclude?: string[];
    mustAvoid?: string[];
    cta?: string;
    emojiPolicy?: "none" | "minimal" | "normal";
    hashtagPolicy?: "none" | "few" | "normal";
  };

  /** Filled by normalize_intake */
  normalized?: {
    locale: string;
    length: "short" | "medium" | "long";
    emojiPolicy: "none" | "minimal" | "normal";
    hashtagPolicy: "none" | "few" | "normal";
  };

  /** Output of BriefAgent */
  brief?: PostBrief;

  /** Output of WriterAgent */
  draft?: {
    postText: string;
    variants?: string[];
    writerNotes?: string; // internal, optional
  };

  /** Final selection after validation */
  final?: {
    postText: string;
    validation: { ok: boolean; issues: string[] };
  };

  hitl?: {
    status: "skipped" | "pending" | "answered";
    questions?: string[];
    answers?: Record<string, string>;
  };

  telemetry?: { step: string; model: string; tokens: number; ms: number }[];
  errors?: { step: string; code: string; message: string; retryable: boolean }[];
};
```

### 3.4 `PostBrief` Schema (Contract Between Brief And Writer)

The BriefAgent must output JSON matching this intent (exact field names are implementation details but should be stable):

| Field | Purpose |
|--------|---------|
| `working_title` | Internal headline for the idea (not necessarily the post opening). |
| `one_line_positioning` | Single sentence: what this post is trying to do. |
| `audience` | `{ description: string, confidence: "high" \| "medium" \| "low" }` |
| `angle` | The sharp point of view or hook direction. |
| `key_points` | `string[]`, max N (e.g., 5) facts or arguments to cover. |
| `structure_plan` | Steps aligned to `contentStyle` (e.g., for `framework`: three pillars with labels). |
| `tone_execution` | Bullet list: how to **execute** the selected tone in language (not repeating the enum label only). |
| `voice_constraints` | Do / don’t derived from tone + brand (e.g., “no exclamation stacking”). |
| `cta` | `{ text?: string, assumed: boolean }` |
| `assumptions` | `string[]` transparent list of gaps filled by the model. |
| `safety_flags` | `string[]` e.g., `financial_claim`, `health_claim`, `comparative_claim`. |
| `hashtags_suggestion` | `string[]` optional; empty if policy `none`. |
| `link_placeholders` | e.g., `[INSERT_LINK: landing page]` if user did not provide URL. |

**WriterAgent input** is: `intake.normalized` + `PostBrief` + workspace policies (hashtag limits, banned terms).

**WriterAgent output** (structured):

- `post_text: string` (required)
- `variants?: string[]` (optional; max 2 for UI simplicity)
- `hook_line: string` (first line or first sentence, for UI emphasis)
- `cta_line: string` (last substantive CTA sentence)

---

## 4. Node Specifications

### 4.1 `normalize_intake` (Code)

**Responsibilities**

- Trim strings, collapse whitespace, max length on `topic`.
- Apply defaults for `locale`, `length`, emoji and hashtag policies.
- Merge **workspace defaults** (e.g., company description) only if you already store them; do not require the user to fill them for v1.

**Outputs**

- Updates `state.normalized`.

**Validation**

- Reject empty `topic` after trim.
- Reject unknown enum values with `400` before graph starts.

### 4.2 `build_brief` — BriefAgent (LLM)

**System role (conceptual)**

- You are a senior LinkedIn editor. Produce a concise **brief**, not the final post.
- Respect user tone and content style strictly.
- Mark uncertainty via `assumptions` instead of asking the user, unless HITL is enabled elsewhere.

**User content**

- Full `intake` + `normalized`.

**Output**

- JSON matching `PostBrief` schema; temperature moderate-low (e.g., 0.4–0.7).

**Failure handling**

- Parse JSON; on failure, run **one** structured repair pass with a smaller prompt or model.
- If still failing → `errors.push` and stop or skip to degraded behavior (product decision: prefer **stop**).

### 4.3 `hitl_gate` (Optional)

**When to use**

- Enterprise customers, regulated industries, or when `safety_flags` contains high-risk categories.

**Behavior**

- If brief contains `clarifying_questions` (optional extension to `PostBrief`), expose 0–2 in UI, interrupt graph, resume with answers merged into `state.hitl.answers`.

**Minimalistic default**

- **Disabled**: BriefAgent instructed not to ask questions; only list `assumptions`.

### 4.4 `write_post` — WriterAgent (LLM)

**System role (conceptual)**

- You write the **final LinkedIn post** in the voice and structure implied by the brief and enums.
- Obey emoji and hashtag policies numerically.
- Do not invent statistics or client names; if a fact is missing, use neutral wording or a bracket placeholder.

**Hard constraints to inject from code**

- Max characters (configurable; LinkedIn ~3000 chars for posts, but you may cap lower for quality).
- Hashtag count caps from `hashtagPolicy`.
- `mustInclude` / `mustAvoid` lists.

**Output**

- Structured: `post_text`, optional `variants`, `hook_line`, `cta_line`.

### 4.5 `validate_post` (Code + Optional LLM Repair)

**Deterministic checks (examples)**

- Non-empty `post_text`; minimum word count for `medium` / `long`.
- Character limit.
- `mustInclude`: each string appears (case-insensitive or fuzzy match policy).
- `mustAvoid`: none appear.
- Hashtag count: parse `#` tokens; enforce policy.
- Emoji count if `emojiPolicy === "none"`.
- No disallowed URLs patterns if you restrict to placeholders only.

**Optional repair**

- If a check fails, call a **small** “EditorRepair” prompt with the checklist failures and ask for a corrected `post_text` only (bounded retries, e.g., max 2).

**Final state**

- `state.final.postText` and `validation.issues` (empty if ok).

### 4.6 `persist_artifacts` (Code)

Store immutable records:

- Raw intake JSON
- `PostBrief` JSON
- Writer output JSON
- Validation result
- Model IDs and token usage

---

## 5. LinkedIn Copy Conventions (Product Policy Layer)

Encode these as **constants** the graph passes to both LLM nodes, not as vague prose:

- Prefer **short paragraphs** and **strong first line**.
- Avoid dense jargon unless `tone` allows and brief says audience expects it.
- **Links:** if URL unknown, use a single obvious placeholder and validate it is replaced before any “publish” flow later.
- **Hashtags:** for `few`, suggest 3–5 relevant tags in brief or end of post per product choice (pick one rule and test).
- **Mentions:** do not `@` people unless user supplied exact handles in `mustInclude`.

---

## 6. API And Frontend (Minimal UX)

### 6.1 Suggested REST Endpoints

- `POST /api/workspaces/:workspaceId/post-generation-runs`  
  Body: `intake` object. Returns `{ runId, status }`.

- `GET /api/workspaces/:workspaceId/post-generation-runs/:runId`  
  Returns status, `brief`, `final`, errors.

- Optional: `POST .../:runId/hitl` with answers if HITL enabled.

### 6.2 Streaming (SSE Event Types)

| Event | Payload |
|--------|---------|
| `run.started` | `{ runId }` |
| `brief.partial` | Optional: streaming JSON if model supports partial structured output; else omit. |
| `brief.final` | `{ brief: PostBrief }` |
| `post.partial` | `{ textDelta }` if streaming tokens for writer. |
| `post.final` | `{ postText, variants?, hookLine, ctaLine }` |
| `validation.final` | `{ ok, issues[] }` |
| `run.completed` | `{ runId }` |
| `run.failed` | `{ code, message }` |

### 6.3 Minimal UI Form

**Always visible**

- Multiline: “What do you want this post to be about?”
- Select: Tone of voice
- Select: Content style

**Advanced (collapsed)**

- Audience, goal, length, language
- Must-include / must-avoid
- CTA, emoji policy, hashtag policy

**Results panel**

- Final post with copy button
- Collapsible “Assumptions” from brief for transparency
- Optional variant tabs if `variants` returned

---

## 7. LangGraph Operational Concerns

### 7.1 Checkpointing

- Checkpoint after `build_brief` and after `write_post` so a retry does not re-spend full tokens unless necessary.

### 7.2 Idempotency

- Client sends `Idempotency-Key` on create; server dedupes within TTL.

### 7.3 Timeouts And Cost

- Per-node timeouts; overall run timeout (e.g., 60–120s).
- Log token usage per node; enforce per-workspace monthly quota.

### 7.4 Model Selection

- **BriefAgent:** capable reasoning model, moderate cost.
- **WriterAgent:** strong language model; can be same as brief or slightly more creative depending on cost.
- **Repair:** cheaper / faster model if quality remains acceptable in evals.

---

## 8. Security And Safety

- **Prompt injection:** treat user `topic` as untrusted; system prompts must refuse instruction overrides; keep tool access none or minimal in this phase.
- **Moderation:** run async classifier on `post_text` if you operate in regulated markets; block or flag before showing “Copy”.
- **PII:** avoid encouraging personal data; scan outputs for obvious accidental leaks if required by policy.

---

## 9. Testing And Evaluation

### 9.1 Automated Tests

- Schema validation tests for every node output fixture.
- Golden-file tests: given fixed intake JSON, snapshot `PostBrief` and `post_text` with **model stubbed** for CI; separate nightly eval with live model.

### 9.2 Human Eval Rubric (Sample)

- Voice match to selected tone (1–5)
- Style match to selected content style (1–5)
- LinkedIn readability (1–5)
- Factual discipline (no invented numbers) (pass/fail)

---

## 10. Implementation Checklist (Engineering)

1. **Shared types** — Zod schemas for `intake`, `PostBrief`, `WriterOutput` in a shared package or duplicated consistently FE/BE.
2. **Graph module** — `textPostGraph.ts` with nodes wired as above.
3. **Persistence** — Prisma models for run + artifacts (align with broader plan in `AGENTIC_LINKEDIN_POST_GENERATION_PLAN.md`).
4. **Service layer** — `PostGenerationService` orchestrates graph compile, invoke, stream.
5. **Routes + auth** — Workspace-scoped, rate limit.
6. **Frontend** — Minimal form + stream consumer + result panel.
7. **Observability** — OpenTelemetry spans per node; attach `runId`.

---

## 11. Evolution Path Toward Full Agentic Product

When you add visuals:

- Reuse `PostBrief` as input to the visual strategist.
- Keep **text graph** stable; add a second graph or a super-graph with a conditional edge `includeVisual` that calls the layout pipeline documented in the main architecture plan.

---

## 12. Summary

- **Minimum user input:** topic (free text) + tone (enum; **14 canonical** UI tones in §2.3.1, **extended** tones in §2.3.2, optional extras in the same section) + content style (enum).
- **Recommended graph:** `normalize_intake` → `build_brief` → `write_post` → `validate_post` → `persist_artifacts`, with optional `hitl_gate` later.
- **Key contract:** `PostBrief` JSON between analysis and writing; **deterministic validation** after writing.
- **UX:** one screen, advanced options collapsed; streaming for perceived speed; transparent `assumptions` for trust.

This specification is sufficient to implement the **Text-Only LinkedIn Post Graph** as the first production slice of your larger agentic roadmap.
