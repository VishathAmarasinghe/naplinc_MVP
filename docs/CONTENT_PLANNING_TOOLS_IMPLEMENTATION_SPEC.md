# Content Planner — Phase 1: Tools Implementation Spec

This document describes **how we will implement the tool layer only** for the multi-agent LinkedIn content planner aligned with [`Content_planner_architecture.txt`](./Content_planner_architecture.txt). Agent orchestration, LangGraph nodes, and “Give me plan” end-to-end flow are **out of scope** here except where they define **what the tools must consume and produce**.

The goal is: when the frontend sends **free-form notes**, **URLs**, and **uploaded file IDs**, the backend can deterministically (**load → structure → chunk → optionally score/filter**) and then (**summarize hierarchically**) to feed later agents—not by stuffing full documents into a single prompt.

---

## 1. Frontend → backend envelope (inputs to the tool pipeline)

On **“Give me plan”**, the client sends one request body (exact field names can match your API; semantics should stay stable):

```json
{
  "topic": "string | null",
  "goal": "string | null",
  "audience": "string | null",
  "postCount": "number | null",
  "notes": "string",
  "urls": ["https://...", "..."],
  "uploadedFileIds": ["uuid-or-storage-key", "..."]
}
```

| Field             | Meaning |
|------------------|---------|
| `notes`           | Plain text from the composer; treated as **`source_type: "notes"`**, always available as UTF-8 text (no extraction). |
| `urls`            | Public or authenticated URLs (**`source_type: "url"`**) — HTML pages, optionally video pages (handled per loader capability). |
| `uploadedFileIds` | Opaque identifiers the backend resolves to stored blobs (S3/local DB, etc.). MIME/extension determines **`pdf` \| `docx` \| `doc`** after resolution. |

**Normalization rule:** Resolve every item into one **canonical “Load input”** before `document_loader`:

```typescript
type NormalizedSource = {
  client_ref: string;       // stable id from client OR synthetic "notes:primary"
  source_type:
    | "notes"
    | "pdf"
    | "docx"
    | "doc"           // legacy Word binary
    | "url"
    | "youtube"       // if URL classified as watch / youtu.be
    | "plain_text";   // future: pasted blobs
  locator:             // interpreter-specific:
    | { kind: "inline_text"; text: string }
    | { kind: "stored_file"; fileId: string; mime?: string; filename?: string }
    | { kind: "url"; url: string };
};
```

`notes` becomes a single normalized source (or split later if product requires multiple blocks).

---

## 2. Tool inventory

Tools are **plain async functions** (later wrapped as LangChain `DynamicStructuredTool` or equivalent). Each tool owns **one** responsibility.

**Ingestion & document intelligence (persists chunks, then **`embedding_vector`**, then summaries / document model):**

| Order | Tool | Deterministic / LLM | Purpose |
|:-----:|------|---------------------|---------|
| 0 | **`source_normalize`** | Deterministic | Map request + resolved files → list of `NormalizedSource`. |
| 1 | **`document_loader`** | Deterministic | Per source → raw UTF-8 `text` + extraction `metadata`. |
| 2 | **`structure_extractor`** | Deterministic (heuristics) | Heading / paragraph segmentation → sections with spans. |
| 3 | **`semantic_chunker`** | Deterministic | Meaning-aware splitting within sections; token/size bounds. |
| 4 | **`chunk_embedding_writer`** | Deterministic (+ embedding API) | Embed **`chunk.text`** → write **`embedding_vector`** (**§7.3**) — prerequisite for **`knowledge_retriever`**. |
| 5 | **`chunk_scorer`** | Deterministic + optional embeddings | Rank chunks for selective summarization. |
| 6 | **`chunk_summarizer`** | **LLM** | Per chunk → `{ summary, key_points }`; persisted (**§7**). |
| 7 | **`section_aggregator`** | **LLM** | Per section roll-up of chunk outputs. |
| 8 | **`global_synthesizer`** | **LLM** | Full document model: global summary, themes, strategic_signals, etc. |

**Strategy Planner & retrieval (PostgreSQL **`pgvector`** + persisted **`document_model`** — architecture §5):**

| Tool | Deterministic / LLM | Purpose |
|------|---------------------|---------|
| **`knowledge_retriever`** | Deterministic (+ embed query, same model/version as chunks) | Semantic top‑**`k`** over **`plan_knowledge_chunks.embedding_vector`**, scoped to **`workspace_id`** + **`plan_id`**. |
| **`document_overview`** | Deterministic | Catalog of document summaries/themes from stored document models (cheap strategist context). |
| **`deep_reader`** | Deterministic | Concatenated **full section text** when retrieval/overview is insufficient (**rare**, token-heavy). |

**Content Generator adjunct (architecture §6):**

| Tool | Deterministic / LLM | Purpose |
|------|---------------------|---------|
| **`format_decision`** | Hybrid (rules + optional LLM) | Map seed + strategy signals → post format; does **not** replace **`knowledge_retriever`** for evidence. |

**Orchestration note:** Strategy / content **agents** compose these tools with LLM prompts; **§3** defines **per-tool** I/O only.

---

## 3. Exact contracts (inputs → outputs)

### 3.0 `source_normalize`

**Input:**

```json
{
  "topic": "string | null",
  "goal": "string | null",
  "notes": "string",
  "urls": ["string"],
  "uploadedFileIds": ["string"]
}
```

**Output:**

```json
{
  "sources": [ /* NormalizedSource[] */ ],
  "errors": [{ "client_ref": "string", "code": "string", "message": "string" }]
}
```

**Errors** are non-fatal per item where possible (e.g. bad URL returns an error row but others continue).

---

### 3.1 `document_loader`

**Purpose:** Extract machine-readable **plain text** (and basic metadata). **No LLM.**

**Input (single source):**

```json
{
  "source_type": "notes | pdf | docx | doc | url | youtube | plain_text",
  "locator": { "..." : "..." },
  "options": {
    "maxChars": "number | null",
    "fetchTimeoutMs": "number | null"
  }
}
```

**Output (success):**

```json
{
  "success": true,
  "client_ref": "string",
  "text": "... utf-8 plain text ...",
  "metadata": {
    "source_type": "string",
    "char_count": 0,
    "page_count": "number | null",
    "title": "string | null",
    "languageGuess": "string | null",
    "extracted_at_iso": "string"
  },
  "warnings": ["string"]
}
```

**Output (failure):**

```json
{
  "success": false,
  "client_ref": "string",
  "code": "EXTRACTION_UNSUPPORTED | FETCH_FAILED | TIMEOUT | PASSWORD_PROTECTED | CORRUPT_FILE | ...",
  "message": "human readable",
  "metadata": {}
}
```

**Expected behavior by `source_type`:**

| Type | Behavior |
|------|----------|
| `notes`, `plain_text` | Passthrough trimming; UTF-8 normalize (NFC). |
| `pdf` | Extract text per page order; concatenate with `\n\n`. |
| `docx` | Extract body text preserving paragraph breaks. |
| `doc` | Legacy binary Word extraction where supported. |
| `url` | HTTP(S) GET → decode primary article text (prefer readability path). |
| `youtube` | Resolve to transcript text lines joined with `\n` (caption-based; may be unavailable). |

---

### 3.2 `structure_extractor`

**Purpose:** Recover **logical sections** without an LLM (regex headings, ALL CAPS lines, numbering patterns, `#` markdown in notes, DOCX outline if available).

**Input:**

```json
{
  "text": "string",
  "metadata": {},
  "options": {
    "maxSections": "number | null",
    "minSectionChars": "number | null"
  }
}
```

**Output:**

```json
{
  "sections": [
    {
      "section_id": "s0",
      "title": "string | null",
      "start_char": 0,
      "end_char": 1200,
      "confidence": "high | medium | low"
    }
  ],
  "full_text_sha256": "string"
}
```

**If no headings found:** Emit a single implicit section `{ "title": null, "start_char": 0, "end_char": len(text), "confidence": "low" }`.

---

### 3.3 `semantic_chunker`

**Purpose:** Build chunks **within** section boundaries where possible (architecture §12: semantic split, sentence-safe, target token band).

**Input:**

```json
{
  "text": "string",
  "sections": [ /* output of structure_extractor */ ],
  "options": {
    "targetTokensMin": 200,
    "targetTokensMax": 800,
    "overlapChars": 0,
    "tokenizer": "rough_char_approx | tiktoken_optional"
  }
}
```

Rough token estimator is acceptable initially: `tokens ≈ ceil(chars / 4)` with documented drift.

**Output:**

```json
{
  "chunks": [
    {
      "chunk_id": "c0",
      "section_id": "s0",
      "text": "...",
      "start_char": 0,
      "end_char": 450,
      "approx_tokens": 200
    }
  ]
}
```

**Invariants:**

- Chunk text is a **substring slice** (or verbatim span) of the loaded text for traceability.
- Do not slice mid-character for multi-byte glyphs (slice on code unit boundaries consistently; prefer **byte offset** internally if needed).

---

### 3.4 `chunk_scorer`

**Purpose:** Implement architecture **Step 4** so we **do not** send every chunk to the LLM.

**Input:**

```json
{
  "chunks": [ /* semantic_chunker output */ ],
  "text": "string",
  "user_context": {
    "topic": "string | null",
    "goal": "string | null",
    "audience": "string | null",
    "query": "string | null"
  },
  "options": {
    "mode": "heuristic_only | embedding_optional",
    "topPercent": 0.35,
    "topKFallback": null
  }
}
```

**Phase 1 `heuristic_only` scoring (always available):**

- Keyword overlap with concatenated `topic+goal`.
- Density: unique non-stopword ratio, digit/code-block presence (cheap signals).
- Section confidence boost (prefer `confidence: high` sections).

**Optional `embedding_optional`:** cosine similarity chunk embedding vs pooled “user intent” embedding (cheap API or local)—same schema.

**Output:**

```json
{
  "scores": [
    {
      "chunk_id": "c0",
      "score": 0.91,
      "signals": {
        "keyword_overlap": 0.2,
        "density": 0.31,
        "section_boost": 0.05
      }
    }
  ],
  "selected_chunk_ids": ["c0", "c2"],
  "selection_reason": "topPercent=0.35"
}
```

**Selection rule:** `selected_chunk_ids` = top `ceil(topPercent * chunks.length)`, minimum **1 chunk** if input non-empty unless `dry_run` disabled in options (future).

---

### 3.5 `chunk_summarizer` (LLM tool)

**Input:**

```json
{
  "chunk_id": "c0",
  "chunk_text": "string",
  "instructions": {
    "focusBullets": [
      "key ideas",
      "frameworks",
      "actionable insights"
    ]
  }
}
```

**Output:**

```json
{
  "chunk_id": "c0",
  "summary": "string",
  "key_points": ["string"],
  "model_meta": {
    "model": "string",
    "finish_reason": "string | null"
  }
}
```

---

### 3.6 `section_aggregator` (LLM tool)

**Input:**

```json
{
  "section_id": "s0",
  "section_title": "string | null",
  "chunk_summaries": [
    { "chunk_id": "string", "summary": "string", "key_points": ["string"] }
  ]
}
```

**Output:**

```json
{
  "section_id": "s0",
  "title": "string",
  "summary": "string",
  "insights": ["string"],
  "importance": 0.85
}
```

`importance` is a **normalized model output** constrained to \[0,1\] in prompting (still a scalar for downstream planners).

---

### 3.7 `global_synthesizer` (LLM tool)

**Input:**

```json
{
  "doc_client_ref": "string",
  "section_models": [
    {
      "title": "string",
      "summary": "string",
      "insights": ["string"],
      "importance": 0.85
    }
  ]
}
```

**Output (aligned with architecture DIA §4–5):**

```json
{
  "doc_id": "same as doc_client_ref or server-assigned canonical id",
  "global_summary": "string",
  "themes": ["string"],
  "sections": [
    {
      "title": "string",
      "summary": "string",
      "importance": 0.8
    }
  ],
  "strategic_signals": ["string"],
  "content_value": "low | medium | high"
}
```

---

### 3.8 `chunk_embedding_writer` (embedding + Postgres)

**Purpose:** After **`semantic_chunker`** persists **`plan_knowledge_chunks`** rows, compute embeddings for **`chunk.text`** (canonical evidence surface) and set **`embedding_vector`** + **`embedding_model`** / **`embedding_dim`** / **`embedding_version`** — **blocking prerequisite** for **`knowledge_retriever`**.

**Input:**

```json
{
  "plan_id": "uuid",
  "workspace_id": "uuid",
  "chunk_ids": ["uuid"],
  "options": {
    "batch_size": 32,
    "skip_if_version_matches": true
  }
}
```

**Output:**

```json
{
  "updated": [{ "chunk_id": "uuid", "dim": 3072 }],
  "skipped": [{ "chunk_id": "uuid", "reason": "already_v2" }],
  "failed": [{ "chunk_id": "uuid", "code": "EMBED_TIMEOUT | QUOTA | ...", "message": "string" }],
  "embedding_model": "string",
  "embedding_version": "string"
}
```

**Storage:** Upserts **`plan_knowledge_chunks.embedding_vector`** (**§7.3**). Idempotent when **`embedding_version`** unchanged.

---

### 3.9 `knowledge_retriever` (PostgreSQL **`pgvector`**)

**Purpose:** Strategy / content agents retrieve **snippet-level evidence** without re-reading whole documents (**architecture §5.1**, retrieval-first).

**Preconditions:**

- Rows exist on **`plan_knowledge_chunks`** for the **`plan_id`**.
- **`embedding_vector`** populated for target chunks (via **`chunk_embedding_writer`**).

**Input:**

```json
{
  "workspace_id": "uuid",
  "plan_id": "uuid",
  "query": "string",
  "top_k": 5,
  "filters": {
    "document_ids": ["uuid"]
  },
  "options": {
    "distance": "cosine",
    "min_similarity": 0.72,
    "include_summary": true
  }
}
```

| Field | Notes |
|-------|--------|
| `query` | Natural-language retrieval query — embedded with the **same model** stored on chunk rows (**`embedding_model`** / **`embedding_version`** mismatch → error or fallback policy). |
| `top_k` | Hard cap (e.g. 3–25). Enforcement in SQL **`LIMIT`**. |
| `filters.document_ids` | Optional whitelist; **`null`/empty** means all documents for this **`plan_id`**. |

**Output:**

```json
{
  "hits": [
    {
      "rank": 1,
      "chunk_id": "uuid",
      "document_id": "uuid",
      "similarity": 0.87,
      "distance": 0.13,
      "text": "substring or full chunk text per product policy",
      "section_id": "s0",
      "source_type": "pdf | docx | url | notes | ...",
      "source_label": "string | null",
      "chunk_summary": "from plan_knowledge_chunk_summaries | null",
      "metadata_preview": {}
    }
  ],
  "query_embedding_meta": {
    "model": "string",
    "dim": 3072,
    "version": "string"
  },
  "empty_reason": null
}
```

**Output when no rows qualify:**

```json
{
  "hits": [],
  "query_embedding_meta": { "...": "..." },
  "empty_reason": "NO_EMBEDDINGS | NO_CHUNKS | FILTER_EXCLUDED_ALL | ..."
}
```

**SQL shape (conceptual):** parameterized `SELECT … FROM plan_knowledge_chunks k JOIN plan_knowledge_documents d ON … WHERE k.workspace_id = $1 AND k.plan_id = $2 AND k.embedding_vector IS NOT NULL ORDER BY k.embedding_vector <=> $query::vector LIMIT $top_k`; map **distance ↔ similarity** (e.g. cosine distance `1 − similarity` depending on pgvector `<=>` vs `<#`). Filter **`document_ids`** with `WHERE d.id = ANY($3)`.

---

### 3.10 `document_overview`

**Purpose:** Cheap **catalog** of persisted document intelligence for the strategist — themes + global summary **without** vector search (**architecture §5.2**).

**Input:**

```json
{
  "workspace_id": "uuid",
  "plan_id": "uuid",
  "options": {
    "max_documents": 50,
    "include_strategic_signals": true,
    "include_embedding_stats": true
  }
}
```

**Output:**

```json
{
  "documents": [
    {
      "document_id": "uuid",
      "asset_id": "uuid | null",
      "source_type": "string",
      "source_label": "string | null",
      "source_url": "string | null",
      "global_summary": "string",
      "themes": ["string"],
      "content_value": "low | medium | high | null",
      "strategic_signals": ["string"],
      "embedding_stats": {
        "chunk_total": 0,
        "embedding_ready_chunks": 0
      },
      "section_headings": ["string"]
    }
  ],
  "documents_truncated": false
}
```

**Storage read path:** Prefer **`plan_knowledge_documents.document_model_json`** (or merged columns **`section_models_json`** + rollup — **§7.1**) plus aggregate counts over **`plan_knowledge_chunks`** / **`embedding_vector` IS NOT NULL**.

---

### 3.11 `deep_reader`

**Purpose:** Retrieve **full section body** when vector hits are too fragmented — **architecture §5.3** (**rare**; burns tokens).

**Input:**

```json
{
  "workspace_id": "uuid",
  "plan_id": "uuid",
  "document_id": "uuid",
  "selector": {
    "type": "section_id",
    "section_id": "s0"
  },
  "options": {
    "max_chars": 12000,
    "append_chunk_summaries": true,
    "strict_order": true
  }
}
```

**Alternative selector:**

```json
{
  "type": "title_contains",
  "substring": "Case studies",
  "case_insensitive": true
}
```

**Output (success):**

```json
{
  "success": true,
  "document_id": "uuid",
  "section_id": "s0",
  "section_title": "string | null",
  "text": "... concatenated spans from qualifying chunks …",
  "char_count": 0,
  "chunk_ids_ordered": ["uuid"],
  "chunk_summaries": [
    { "chunk_id": "uuid", "summary": "string", "key_points": ["string"] }
  ]
}
```

**Output (failure):**

```json
{
  "success": false,
  "document_id": "uuid",
  "code": "SECTION_NOT_FOUND | AMBIGUOUS_TITLE_MATCH | EXCEEDS_max_chars_TRUNCATED",
  "message": "string",
  "partial": {}
}
```

**Resolution:** Uses **`chunk.metadata_json`** (**section ids / offsets**) to order chunks; joins **`plan_knowledge_chunk_summaries`** when **`append_chunk_summaries`** is true. If metadata lacks section ids, fall back to **character span** from **`plan_knowledge_documents.section_models_json`** or reject with **`SECTION_NOT_FOUND`**.

---

### 3.12 `format_decision` (Content Generator)

**Purpose:** Choose LinkedIn **surface format** for a single post idea (**architecture §6.2**). Not a retriever; may call **`knowledge_retriever`** separately for evidence.

**Input:**

```json
{
  "workspace_id": "uuid",
  "plan_id": "uuid",
  "post_seed": {
    "working_title": "string | null",
    "angle": "string | null",
    "pillar": "string | null"
  },
  "strategy_context": {
    "tone": "string | null",
    "narrative_arc": "string | null",
    "content_pillars": ["string"]
  },
  "audience": "string | null",
  "options": {
    "allowed_formats": ["TEXT", "CAROUSEL", "QUESTION"],
    "prefer_llm": false
  }
}
```

(`ContentPlanItemType` in Prisma currently: **`TEXT`**, **`CAROUSEL`**, **`QUESTION`**. Expand this list when the schema adds more post shapes.)

**Output:**

```json
{
  "recommended_type": "TEXT",
  "confidence": "high | medium | low",
  "rationale": "string",
  "secondary_options": [
    { "type": "CAROUSEL", "rationale": "string" }
  ],
  "hook_suggestion": "string | null"
}
```

**Note:** Enum values should stay aligned with **`ContentPlanItemType`** in Prisma. **`prefer_llm: true`** allows a small model to pick among **`allowed_formats`** when rules tie.

---

## 4. NPM / Node packages (recommended stack)

Aligned with **plain Node + TypeScript** backend.

### 4.1 PDF

| Package | Notes |
|---------|-------|
| **`pdf.js-extract`** | **Already present** in backend `package.json`. Good fit for extracting text pages from PDF buffers on the server. |
| `pdf-parse` | Common alternative wrapping `pdf.js`; overlaps with above—pick **one** to avoid duplication. |

**Recommendation:** Ship phase 1 with **`pdf.js-extract`** unless profiling shows gaps (scanned PDFs need OCR—which is **out of scope** for this doc).

---

### 4.2 Word

| Package | Notes |
|---------|-------|
| **`word-extractor`** | **Already present** (`word-extractor` + `@types/word-extractor`). Targets **legacy `.doc`** (binary Word). |
| **`mammoth`** | **Recommended to add for `.docx`** (modern Office Open XML): `extractRawText` → clean UTF-8 body text fast. |

**.doc vs .docx:** After MIME/extension detection, route **`docx` → mammoth**, **`doc` → word-extractor**. If a file is mislabeled, attempt fallback chain with clear error codes.

---

### 4.3 URL / web article

No single standard library; pragmatic stack:

| Approach | Packages / APIs |
|---------|----------------|
| Lightweight | `fetch` (Node 18+) + **`@mozilla/readability`** (+ `jsdom` for DOM) to extract primary article body. |
| Heavy / JS-required pages | **`playwright`** or **puppeteer** (later phase; costly in serverless)—document as optional Tier-2 fetcher returning `FETCH_FAILED`/paywall hints. |

**Phase 1 default:** readability + timeouts + max size caps.

---

### 4.4 YouTube

| Package / method | Notes |
|------------------|------|
| `youtube-transcript` (npm) | Common community package for caption-style transcripts (**verify license and breakage** across API changes). |
| Third-party captions API | If product already uses one vendor, unify there. |

**Contract:** Loader returns **`code: NO_TRANSCRIPT`** when captions are missing (music-only, privacy, region).

---

### 4.5 Chunking / token counting (optional upgrade)

| Package | Notes |
|---------|-------|
| `js-tiktoken` or LangChain tokenizer utilities | Sharper boundaries than chars/4 for `semantic_chunker` options. |

---

## 5. File layout (per architecture “one file per tool”)

Suggested under a new graph module:

```text
src/modules/contentPlanner/
  tools/
    sourceNormalize.tool.ts
    documentLoader.tool.ts
    structureExtractor.tool.ts
    semanticChunker.tool.ts
    chunkScorer.tool.ts
    chunkEmbeddingWriter.tool.ts   // OpenAI embed + SQL upsert pgvector
    chunkSummarizer.tool.ts       // wraps LLM
    sectionAggregator.tool.ts      // wraps LLM
    globalSynthesizer.tool.ts      // wraps LLM
    knowledgeRetriever.tool.ts     // pgvector top-k
    documentOverview.tool.ts
    deepReader.tool.ts
    formatDecision.tool.ts
```

Loaders split internally if preferred:

```text
  tools/loaders/
    pdf.loader.ts
    docx.loader.ts
    doc.loader.ts
    url.loader.ts
    youtube.loader.ts
```

---

## 6. End-to-end “one document” merge result (for agent state)

After running tools for each normalized source, merge to:

```json
{
  "document_models": [
    {
      "doc_id": "string",
      "client_ref": "string",
      "source_type": "string",
      "global_summary": "string",
      "themes": ["string"],
      "sections": [
        { "title": "string", "summary": "string", "importance": 0.8 }
      ],
      "strategic_signals": ["string"],
      "artifacts": {
        "raw_char_count": 0,
        "chunk_count": 0,
        "summarized_chunk_count": 0
      }
    }
  ]
}
```

This matches the **Document Intelligence Agent** output shape in the architecture and is what **Strategy Planner** will consume later.

---

## 7. Persistence: PostgreSQL + pgvector (where everything lives)

The LLM runs **once per selected chunk** (after `chunk_scorer`). Below maps **logical layers** to **concrete tables** aligned with this repo’s Prisma models (`backend/prisma/schema.prisma`). **Vectors for retrieval live in Postgres** via **`pgvector`**, alongside text and summaries—not in a separate vector SaaS unless you introduce one later.

### 7.1 Logical layers vs physical tables

| Layer | Contents | PostgreSQL placement (recommended) |
|-------|----------|-------------------------------------|
| **A — Uploaded bytes / URL pointers** | Original file blobs or CDN URLs (`WorkspaceUploadAsset.url`) | **`workspace_upload_assets`** — existing. `PlanKnowledgeDocument.asset_id` FK when the row came from an upload id. URLs-only sources: **`plan_knowledge_documents.source_url`** (no `asset_id`). |
| **B — Extraction snapshot** | Plain UTF-8 from `document_loader` + extractor metadata | **`plan_knowledge_documents`**: **`raw_text`** (`TEXT`), **`metadata_json`** (`jsonb`) — e.g. `page_count`, `title`, MIME, extractor warnings. One row **per normalized source** per **`content_plans`** plan. |
| **C — Structure, chunks, scores** | Sections, spans, semantic chunks, scorer outputs | **`plan_knowledge_chunks`**: **`text`**, **`token_count`**, **`chunk_index`** (already). Put **section ids, byte offsets, `chunk_scorer` scores, `selected` flag** in **`metadata_json`** (or add typed columns later if you outgrow JSON). **One row per chunk per document.** |
| **D — Embeddings (for similarity / retriever)** | Float vector dimension **D** matching your embedding model | **`plan_knowledge_chunks`**: a dedicated **`pgvector`** column **`embedding_vector vector(D)`**. See **§7.3**. *Today the schema stores **`embedding` as `Json`***—treat that as legacy / dual-write during migration until everything reads **`embedding_vector`**. Keep **`embedding_model`**, **`embedding_dim`**, **`embedding_version`** for reproducibility and re-embedding jobs. Optional: **`embedding`** `jsonb` **drop after cutover**, or retain for backups. |
| **E — Per-chunk LLM summaries** | `summary`, `key_points`, model id, latency, **`prompt_version`** | **Prefer a child table**: **`plan_knowledge_chunk_summaries`** (you add via migration) — **`chunk_id`** → `plan_knowledge_chunks.id`, **`summary`** `TEXT`, **`key_points`** `jsonb`, **`prompt_version`** `TEXT`, **`model`** `TEXT`, **`latency_ms`** `INT`, **`created_at`**. Unique **`(chunk_id, prompt_version)`** if you rerun prompts. *Alternative:* `jsonb` on the chunk row (simpler, worse for versioning and partial updates). |
| **F — Section-level LLM rollup** | One object per logical section after `section_aggregator` | **Option 1:** `jsonb` on **`plan_knowledge_documents`** e.g. new column **`section_models_json`**. **Option 2:** nested under **`F — global document model`**. Single column avoids join sprawl during early rollout. |
| **G — Global document model** | Output of **`global_synthesizer`** (`global_summary`, `themes`, `sections[]`, `strategic_signals`, …) | **Option 1:** new **`document_model_json`** `jsonb` on **`plan_knowledge_documents`** (one JSON blob per uploaded/ingested doc). **Option 2:** run-level rollup on **`content_plan_runs`**: **`normalized`** or **`strategy`** expanded to `{ "document_models": [...] }` when the planner aggregates all sources — use if you persist “final merged view once per pipeline run”. **Both** can coexist: document-level truths in **`plan_knowledge_documents`**, run snapshot in **`content_plan_runs`**. |

**Run envelope (“Give me plan” click)**

| Contents | PostgreSQL placement |
|---------|-------------------------|
| Request payload (`topic`, `goal`, `notes`, `urls`, uploaded ids…) | **`content_plan_runs.intake`** `jsonb` — already fits the incoming envelope per run. |
| Normalized pipeline state / merged knowledge pointer set | **`content_plan_runs.normalized`** `jsonb` — optional refs to `plan_knowledge_documents.id` lists, versions, ingestion status. |

**Orchestration outputs (strategy / posts)** stay in existing **`strategy`**, **`final`** on **`content_plan_runs`** unless you redesign those shapes.

---

### 7.2 Entity relationship (mental model)

```text
content_plans
  └── plan_knowledge_documents        ← one row per source (notes/url/file)
        └── plan_knowledge_chunks     ← canonical chunk text + scorer metadata + vector
              └── plan_knowledge_chunk_summaries   ← NEW: LLM outputs per summarized chunk

content_plan_runs
  ├── intake / normalized             ← envelope + ingestion bookkeeping
  ├── strategy / final                ← downstream agents

workspace_upload_assets               ← binaries / stored file URLs referenced by asset_id
```

---

### 7.3 pgvector: concrete column + indexes

**Prerequisites**

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

**Column placement (canonical)**

- Table: **`plan_knowledge_chunks`**
- Column: **`embedding_vector`** of type **`vector(D)`**, where **`D`** equals embedding width for your model (e.g. OpenAI **`text-embedding-3-large`**: **`3072`** unless you configure reduced dimensions—in that case **`D`** must match the API).

**Indexing (query with cosine distance — usual for normalized embeddings)**

```sql
CREATE INDEX plan_knowledge_chunks_embedding_vector_hnsw
  ON plan_knowledge_chunks
  USING hnsw (embedding_vector vector_cosine_ops);
```

Alternative for very large cardinality or constrained memory: **`ivfflat`** with `lists` tuned after **`ANALYZE`**.

**Query pattern**

- Store **embedding** vectors for **`chunk.text`** (or **chunk summary** if product prefers semantic search over extracted prose—pick one convention and stick to it; **default: embed `chunk.text`** for fidelity to evidence).
- **Retriever tool:** compute query embedding → **`ORDER BY embedding_vector <=> :query`** (cosine `<=>`) **filtered by `plan_id` / `workspace_id` / `document_id`** — same row already holds **`text`** and (via FK) summaries for/snippets.

**Prisma**

- Native **`vector`** is often modeled as **`Unsupported("vector(3072)")`** (adjust dimension), with the column added in a **`prisma migrate`** SQL step or **`prisma db execute`**—verify your Prisma version’s pgvector guidance.
- Application code reads/writes embeddings with **`$queryRaw` / parameterized SQL** until the client maps the type cleanly—or use a thin repository that casts `number[]` → `vector`.

**Migration path from current `embedding` Json**

1. Add **`embedding_vector`** nullable.
2. Backfill rows (batch job casting JSON array → **`vector`**).
3. Deploy retriever reads from **`embedding_vector`**.
4. Optionally drop **`embedding`** Json or leave read-onlyfor debug.

---

### 7.4 What not to duplicate

| Data | Prefer |
|------|--------|
| Full raw PDF bytes | **`workspace_upload_assets.url`** (+ MIME/size); **`plan_knowledge_documents.raw_text`** holds derived text once extracted. |
| Chunk text twice | **`plan_knowledge_chunks.text`** is the single canonical span; summaries reference it by FK. |

---

### 7.5 In-memory vs durable during a single run

- **Streaming UI:** Accumulate summaries in graph **state** + emit SSE (`tool_call` / `tool_result`).
- **Commit:** After each summarized chunk → upsert `plan_knowledge_chunk_summaries`; write embeddings to `plan_knowledge_chunks.embedding_vector`; document-level rollup to `plan_knowledge_documents.document_model_json` (or naming you choose).

LangGraph checkpoints (if used) supplement SQL but **SQL + pgvector remain the source** for audits, dashboards, “resume without recalling every chunk LLM.”

---

### 7.6 What you can skip early

| Skip | Risk |
|------|------|
| **`plan_knowledge_chunk_summaries` table**, store summary only inline in run JSON | Faster to ship but harder to cite-by-chunk and re-embed summaries. |
| **`knowledge_retriever`** without HNSW **/ IVFFlat** on large plans | Dev OK; production needs an index on **`embedding_vector`** (**§7.3**). |
| HNSW index until row count warrants it | Sequential scan acceptable for tiny dev datasets only. |

---

## 8. Non-goals (phase 1)

- **Standalone** vector database (Pinecone / Weaviate-only, etc.) — **not** required if **pgvector on your existing Postgres** stays the store (**§7.3**).
- **Hybrid retrieval** (BM25 + vector fusion, cross-encoder reranking, query expansion) — **`knowledge_retriever`** is **pgvector top‑k** only until you add these layers.
- OCR for scanned PDFs / images inside Word.
- Full legal compliance review of third-party transcript extraction.
- Replacing product copy for the “Give me plan” button (API route naming only referenced here).

---

## 9. Summary

- **Tools:** normalize sources from **notes + URLs + upload IDs**, then **load → structure → chunk → embed (pgvector) → score → selective LLM summarize → section → global model**; **Strategy / content** use **`knowledge_retriever`**, **`document_overview`**, **`deep_reader`**, **`format_decision`** (**§2–3.12**).
- **Exact JSON contracts** above are the **source of truth** for implementation and tests.
- **PDF:** use existing **`pdf.js-extract`**. **Word:** add **`mammoth` for `.docx`**, keep **`word-extractor` for `.doc`**. **Web:** **`@mozilla/readability` + `jsdom`**. **YouTube:** caption transcript package with graceful **NO_TRANSCRIPT** failures.

When this layer is stable, LangGraph nodes become thin orchestration over these tools with streaming events (`tool_call` / `tool_result`) as described in the architecture document.

See **§7** for PostgreSQL **`pgvector`** placement on **`plan_knowledge_chunks`**, **`plan_knowledge_chunk_summaries`**, and document-level **`jsonb`** alongside **`workspace_upload_assets`** / **`content_plan_runs`**.
