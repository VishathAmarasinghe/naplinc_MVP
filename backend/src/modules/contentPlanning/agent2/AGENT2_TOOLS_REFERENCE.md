# Agent2 tools — behavior reference

This document describes how each Agent2 executor works **as implemented** under `tools/*.tool.ts`: inputs, step-by-step processing, outputs, and where data is read, written, or sent to an LLM / embedding API.

**Related:** contract types in `contracts.ts`, persistence helpers in `persistence.ts`, OpenAI wiring in `llm.ts` (`createDefaultAgent2Deps()`).

**Database tables (Prisma):**

| Table | Maps to |
|-------|---------|
| `plan_knowledge_documents` | `PlanKnowledgeDocument` — one row per ingested source document for a plan |
| `plan_knowledge_chunks` | `PlanKnowledgeChunk` — text slices + optional JSON `embedding`, `metadataJson` |
| `plan_knowledge_chunk_summaries` | `PlanKnowledgeChunkSummary` — LLM summaries per chunk |
| `workspace_upload_assets` | `WorkspaceUploadAsset` — uploaded files for extraction |

The tools below **do not** create documents or chunks unless noted; most ingestion that inserts into `plan_knowledge_documents` / `plan_knowledge_chunks` happens elsewhere in the content-planning pipeline. Agent2 tools assume rows exist when they query by `plan_id` / `workspace_id`.

---

## 1. `executeSourceNormalize`

**Capability:** Turn a coarse intake envelope (notes, URL list, upload IDs) into a **uniform list of sources**, each with a stable `client_ref`, `source_type`, and `locator` (`inline_text`, `url`, or `stored_file`).

### Input

- `notes`, `urls[]`, `uploadedFileIds[]`, optional `topic` / `goal` (not used in current implementation for normalization logic).

### Processing (step by step)

1. Initialize empty `sources` and `errors` arrays.
2. If `notes` is non-empty after trim, append one source: `client_ref: "notes:primary"`, `source_type: "notes"`, locator `inline_text` with the notes string.
3. For each URL string: skip empty strings with error `EMPTY_URL`; otherwise validate with `new URL(url)`. On failure, record `INVALID_URL`. On success, push a source with `client_ref` like `url:{index}:{url prefix}`, `source_type` `"youtube"` if host looks like YouTube else `"url"`, locator `url`.
4. For each uploaded file id: skip empty with `EMPTY_ID`; otherwise push a source with `client_ref: "file:{fileId}"`, `source_type: "plain_text"`, locator `stored_file` with `fileId`.
5. Return `{ sources, errors }`.

### Output

- `sources`: list of `NormalizedSource`.
- `errors`: per-item validation issues (empty URL/id, invalid URL).

### Persistence, LLM, network

- **None.** Pure in-memory transformation.

---

## 2. `executeDocumentLoader`

**Capability:** For **one** normalized source, produce **plain text** plus lightweight metadata (length, optional title, extraction time).

### Input

- `source_type`, `client_ref`, `locator` (`inline_text` | `url` | `stored_file`).
- Optional `options.maxChars` (default **200000**), `fetchTimeoutMs` (passed through ingestion where applicable).

### Processing (step by step)

1. Read `maxChars` (default 200000) and record `extracted_at_iso` as current UTC timestamp.
2. **Inline:** Take `locator.text`, slice to `maxChars`. Success with `char_count`, optional warning if truncated.
3. **URL:** Call `fetchLinkContentWithRetry(url, 2)` from `contentPlanning.ingestion`. Slice text to `maxChars`. Attach `title` from fetch if present.
4. **Stored file:** Load `workspace_upload_assets` by `fileId` via **Prisma**. If missing → failure `ASSET_NOT_FOUND`. Else call `extractAssetText(asset.url, mimeType)`. If not parsed → `EXTRACTION_UNSUPPORTED` or `EXTRACTION_FAILED`. On success, slice text to `maxChars`. Optionally add warning `low_lexical_diversity` if a simple density score is below 0.05.
5. On thrown errors → `FETCH_FAILED`.
6. Unsupported locator kind → `UNSUPPORTED_LOCATOR`.

### Output

- Success branch: `text`, `metadata` (source_type, char_count, page_count when available from PDF-style extraction, title for URLs, `extracted_at_iso`, `languageGuess` currently always `null`).
- Failure branch: `code`, `message`, `metadata` extras for extraction failures.

### Persistence, LLM, network

- **Reads DB:** `WorkspaceUploadAsset` for file locators only.
- **Network:** HTTP fetch for URLs; asset URL fetch inside `extractAssetText`.
- **No LLM.** Does not write Prisma rows.

---

## 3. `executeStructureExtractor`

**Capability:** Split document text into **sections** with character ranges for downstream chunking. Uses **regex heuristics**, not an LLM.

### Input

- `text`, optional `metadata`, optional `options.maxSections` (default **80**), `minSectionChars` (present in contract; **not used** in current implementation).

### Processing (step by step)

1. Scan the full text with a multiline regex for lines that look like:
   - Markdown headings: `#` … `######` followed by title text, or
   - “ALL CAPS” style headings: `[A-Z][A-Z0-9 ,.&\-]{2,60}:?` (single line).
2. Each match becomes a **marker** with `start` index, stripped `title`, and confidence `high` if markdown `#`, else `medium`.
3. If **no markers**, emit a single section `section_id: "s0"`, spanning the entire text, confidence `low`.
4. Otherwise, for each marker up to `maxSections`, define a section from this marker’s start to the next marker’s start (or end of text). Section ids are `s0`, `s1`, … in order.
5. Compute **SHA-256** hex of the full input text as `full_text_sha256`.

### Output

- `sections[]`: `section_id`, `title`, `start_char`, `end_char`, `confidence`.
- `full_text_sha256`.

### Persistence, LLM, network

- **None.**

---

## 4. `executeSemanticChunker`

**Capability:** Turn **full text + structure sections** into **smaller text chunks** with stable ids and approximate token counts. This is the **Agent2 chunking** implementation used when tools run in sequence (distinct from `chunkTextOpenAIStyle` in `contentPlanning.embedding.ts`, which is legacy/other paths).

### Input

- `text` (must be the same string used to build `sections`).
- `sections` from `executeStructureExtractor`.
- Optional `options`: `targetTokensMin` (default **200**), `targetTokensMax` (default **800**), `overlapChars` (default **0**).

### Processing (step by step)

1. Derive a character window: `targetChars = clamp(targetMax * 4, 400, 3200)` (so chunk size is driven by max token estimate × 4 chars, capped).
2. **Slice by sections:** For each section, take `text.slice(start_char, end_char)` trimmed. If all section slices are empty, fall back to the whole document as one slice `s0`.
3. For each section body, **split into windows** with `splitParagraphWindow`:
   - Normalize `\r`, trim.
   - Walk forward in windows of about `targetChars` characters.
   - If not at end of text, try to break at the last `\n\n` within the window (if that break is not too early), to prefer paragraph boundaries.
   - Advance by `end - overlapChars` for overlap between consecutive windows.
4. For each final piece, compute `start_char` / `end_char` using `text.indexOf(piece, sectionStart)` (fallback to section start if not found).
5. Assign `chunk_id` as `c0`, `c1`, … in order; `approx_tokens = ceil(len/4)` minimum 1.

### Output

- `chunks[]`: `chunk_id`, `section_id`, `text`, `start_char`, `end_char`, `approx_tokens`.

### Persistence, LLM, network

- **None.**

---

## 5. `executeChunkScorer`

**Capability:** Rank semantic chunks for **selective summarization** (architecture Step 4): align chunks with **user intent** using **OpenAI embeddings** when possible, plus **information density** and a **section** signal; then keep only the top fraction (`topPercent`, default **~35%**).

### Input

- `chunks` (semantic chunks with `text`, `section_id`, …).
- Full document `text` (carried for callers / contracts).
- `user_context` (`topic`, `goal`, `audience`, `query`).
- Optional **`deps`** (second argument): `Pick<Agent2Deps, "embedTexts">` from `createDefaultAgent2Deps()`.
- `options`:
  - **`topPercent`** — clamped **0.05–0.95**, default **0.35** (architecture “top ~30–40%”).
  - **`mode`** — `"embedding_intent"` \| `"heuristic_only"`. **Default:** `embedding_intent` when `deps.embedTexts` is provided, otherwise `heuristic_only`.
  - **`embed_batch_size`** — chunk texts per embedding API call (default **32**, max **64**).

### Processing (step by step)

**A — Embedding intent (default when `deps` is passed and mode is not forced to heuristic)**

1. Build a single **intent string** from non-empty `topic`, `goal`, `audience`, `query` (joined); if empty, use `"content"`.
2. Truncate intent to **8000** chars; **embed once** via `deps.embedTexts([intent])` → query vector.
3. For each chunk, truncate text to **8000** chars; collect embeddings in **batches** (`embed_batch_size`).
4. For each chunk: **cosine similarity** between query vector and chunk vector → map cosine \([-1,1]\) to \([0,1]\) via `(cos + 1) / 2` clamped (`cosineToSimilarity01`).
5. Also compute **keyword_overlap** and **density** (same heuristics as before) for observability in `signals`.
6. **section_boost:** `0.05` if `section_id !== "s0"`, else `0`.
7. **Composite score:** `min(1, embedding_similarity * 0.55 + density * 0.4 + section_boost)` — embedding replaces keyword as the primary semantic signal (matches Content_planner_architecture: similarity + density + section importance proxy).
8. Sort descending; select **`ceil(n_chunks * topPercent)`**, minimum **1** chunk when `n_chunks > 0`.

**B — Heuristic only (`mode: heuristic_only` or no `deps`)**

1. Same `topPercent` selection rule.
2. **score** = `min(1, keyword_overlap * 0.55 + density * 0.4 + section_boost)` (no API calls).

**Resilience**

- If embedding the intent fails or returns an empty vector → falls back to heuristic scoring and notes this in `selection_reason`.
- If `embedTexts` throws → catch, fall back to heuristic; append `embedding_fallback=heuristic` to `selection_reason`.

### Output

- `scores[]`: each includes `signals.keyword_overlap`, `signals.density`, `signals.section_boost`, and **`signals.embedding_similarity`** when the embedding path ran successfully.
- `selected_chunk_ids`, `selection_reason` (includes `mode=…`, optional truncation of intent for logs).

### Persistence, LLM, network

- **Embedding API** (OpenAI) when using **`embedding_intent`** with valid `deps`. **No chat completion.**
- **None** for heuristic-only mode.

---

## 6. `executeChunkEmbeddingWriter`

**Capability:** For existing **`PlanKnowledgeChunk`** rows, compute **embedding vectors** (via OpenAI embeddings API through `embedTexts`) and **persist** them on each row.

### Input

- `plan_id`, `workspace_id`, `chunk_ids[]`.
- Optional `batch_size` (default **32**), `skip_if_version_matches` (default **true**).

### Processing (step by step)

1. **Load rows** from Prisma: chunks whose `id` is in `chunk_ids` **and** `planId` and `workspaceId` match. Select `id`, `text`, `embeddingVersion`, `embedding`.
2. For each requested id: if no row → `skipped` `not_found`. If skip mode and version matches config and embedding already set → `skipped` `already_version`.
3. Remaining ids are batched. For each batch, call **`deps.embedTexts(batchTexts)`** (OpenAI embedding API + retry logic from content planning).
4. For each vector: if empty → `failed` `EMPTY_EMBED`. Else **update** the chunk row: `embedding` (JSON), `embeddingModel`, `embeddingDim`, `embeddingVersion`.
5. Batch API failures mark whole batch as `EMBED_FAILED`.

### Output

- `updated[]` with `dim`, `skipped[]` with `reason`, `failed[]` with `code`/`message`, plus `embedding_model` and `embedding_version` from deps.

### Persistence, LLM, network

- **Writes DB:** `plan_knowledge_chunks.embedding`, `embeddingModel`, `embeddingDim`, `embeddingVersion`.
- **Calls embedding API** (not chat LLM).
- **No chat completion.**

---

## 7. `executeChunkSummarizer`

**Capability:** Summarize **one chunk’s text** with an LLM into a short summary and bullet **key points** (JSON).

### Input

- `chunk_id`, `chunk_text`, optional `instructions.focusBullets`.

### Processing (step by step)

1. Build system prompt: JSON-only response with `summary` and `key_points`.
2. User content = focus line + chunk text truncated to **12000** chars.
3. Call **`deps.llm.completeChat`** with step **`chunk_summary`** (`config/models.yaml`), `response_format: json_object`.
4. Parse JSON from response (strips markdown fences via `parseModelJson`). Fallback summary from raw content if empty.

### Output

- `chunk_id`, `summary`, `key_points[]`, optional `model_meta`.

### Persistence, LLM, network

- **LLM chat:** yes (`completeChat`).
- **Does not write DB by itself.** To persist summaries, the orchestrator must call **`persistChunkSummary`** in `persistence.ts` → inserts **`plan_knowledge_chunk_summaries`**.

---

## 8. `executeSectionAggregator`

**Capability:** Combine **multiple chunk-level summaries** into one **section-level** summary, insights list, and importance score.

### Input

- `section_id`, `section_title`, `chunk_summaries[]` (`chunk_id`, `summary`, `key_points`).

### Processing (step by step)

1. System prompt asks for JSON: `title`, `summary`, `insights[]`, `importance` (0–1).
2. User payload is JSON string of section id, title, and chunk summaries (truncated to ~14000 chars).
3. **`deps.llm.completeChat`** with step **`section_summary`** (`config/models.yaml`), JSON mode.
4. Map parsed fields to output; title falls back to input section title or `"Section"`.

### Output

- `section_id`, `title`, `summary`, `insights`, `importance`.

### Persistence, LLM, network

- **LLM chat:** yes.
- **No DB write** inside the tool.

---

## 9. `executeGlobalSynthesizer`

**Capability:** Produce a **document-level** view: global summary, themes, per-section summaries, strategic signals, and **content_value** (`low` | `medium` | `high`).

### Input

- `doc_client_ref` (string echoed back as `doc_id`).
- `section_models[]`: each has `title`, `summary`, `insights`, `importance`.

### Processing (step by step)

1. System prompt requests JSON keys: `global_summary`, `themes`, `sections`, `strategic_signals`, `content_value`.
2. User message includes doc ref and stringified `section_models` (truncated ~14k).
3. **`deps.llm.completeChat`** with step **`document_summary`** (`config/models.yaml`), JSON mode.
4. Normalize `content_value` to allowed enum; fill arrays safely.

### Output

- `doc_id`, `global_summary`, `themes`, `sections[]`, `strategic_signals`, `content_value`.

### Persistence, LLM, network

- **LLM chat:** yes (larger model).
- **Does not write DB by itself.** To persist on the document row, call **`persistDocumentModelJson(prisma, documentId, output)`** → updates **`plan_knowledge_documents.document_model_json`**.

---

## 10. `executeKnowledgeRetriever`

**Capability:** **Semantic search** over chunks in a plan: embed the query, compare to **stored chunk embeddings** using **cosine similarity**, return top‑K hits (optional latest chunk summary per hit).

### Input

- `workspace_id`, `plan_id`, `query`, `top_k` (clamped **1–50**).
- Optional `filters.document_ids`, `min_similarity` (default **0.05**), `include_summary` (default **true**).

### Processing (step by step)

1. Normalize query; default to `"content"` if empty after trim.
2. **`embedTexts([query])`** — if the returned vector is empty → `empty_reason: QUERY_EMBED_FAILED`.
3. **Load chunks** from Prisma: `workspaceId`, `planId`, optional `documentId in filters`, up to **2000** rows, include document source fields and optionally latest summary row per chunk.
4. If zero rows → `empty_reason: NO_EMBEDDINGS` (means **no chunk rows** for that filter, not strictly “no embedding vectors”).
5. Filter to rows where `embedding` is not null; parse stored JSON to number array; compute **cosine similarity** with query vector.
6. Keep rows with similarity ≥ `minSim`, sort descending, take **`top_k`** (max 50).
7. Build hit objects with truncated chunk text (4000 chars), section id from `metadataJson.section_id` or `sectionId`, optional `chunk_summary`.

### Output

- `hits[]` with rank, ids, similarity, distance `1 - similarity`, text preview, metadata preview.
- `query_embedding_meta` (model, dim, version).
- `empty_reason` null on success; otherwise `QUERY_EMBED_FAILED`, `NO_EMBEDDINGS`, or `FILTER_OR_THRESHOLD` when chunks existed but none passed the similarity cutoff.

### Persistence, LLM, network

- **Reads DB:** chunks (+ documents, optional summaries).
- **Embedding API:** yes (query only).
- **No chat LLM.** Chunks without embeddings are excluded from ranking (they never enter `withEmb`).

---

## 11. `executeDocumentOverview`

**Capability:** **Read-only catalog** of all knowledge documents for a plan: surfaces persisted **`document_model_json`** (global summary, themes, etc.) plus **embedding coverage** stats per document.

### Input

- `workspace_id`, `plan_id`.
- Optional `max_documents` (default **50**), `include_strategic_signals`, `include_embedding_stats` (both default true unless set false).

### Processing (step by step)

1. Query **`plan_knowledge_documents`** for the plan, ordered by `createdAt` asc, take `max + 1` to detect truncation.
2. For each document (up to `max`), load all its chunks (id only + embedding presence), count `chunk_total` and how many have non-null `embedding`.
3. Parse `documentModelJson` for `global_summary`, `themes`, `strategic_signals`, `content_value`, section titles.
4. If options disable signals/stats, return empty arrays or zeroed stats as implemented.

### Output

- `documents[]` with ids, source metadata, model fields, `embedding_stats`, `section_headings`.
- `documents_truncated` if more than `max_documents` exist.

### Persistence, LLM, network

- **Reads DB only.** No writes, no LLM.

---

## 12. `executeDeepReader`

**Capability:** For one **document** in a plan, load its chunks in **`chunkIndex`** order, filter to a **single section** (by metadata `section_id` or by `section_title` substring), concatenate chunk text (optional summaries alongside).

### Input

- `workspace_id`, `plan_id`, `document_id`.
- `selector`: either `{ type: "section_id", section_id }` or `{ type: "title_contains", substring, case_insensitive? }`.
- Optional `max_chars` (default **12000**), `append_chunk_summaries` (default **true**), `strict_order` (on contract; **not referenced** in current implementation).

### Processing (step by step)

1. Fetch all chunks for the document + plan + workspace, ordered by `chunkIndex` ascending.
2. If none → failure `NO_CHUNKS`.
3. **Section id selector:** keep chunks whose `metadataJson.section_id` or `sectionId` matches. If none → `SECTION_NOT_FOUND`.
4. **Title contains selector:** keep chunks whose `metadataJson.section_title` contains the substring (case handling per flag). If **more than one** chunk group matches (ambiguous) → `AMBIGUOUS_TITLE_MATCH`. If zero → `SECTION_NOT_FOUND`.
5. Concatenate selected chunk texts with `\n\n`. Truncate to `max_chars`.
6. If `append_chunk_summaries`, attach latest summary per chunk (same shape as retriever).

### Output

- Success: `text`, `char_count`, `chunk_ids_ordered`, `chunk_summaries`, resolved `section_id` / `section_title`.
- Failure: `code`, `message`, optional `partial`.

### Persistence, LLM, network

- **Reads DB:** chunks and optional summary rows.
- **No LLM** (reads previously stored summaries if any).

---

## 13. `executeFormatDecision`

**Capability:** Recommend a LinkedIn post **format**: `TEXT`, `CAROUSEL`, or `QUESTION`, with rationale and optional hook text.

### Input

- `workspace_id`, `plan_id` (passed through for orchestrator context; **not read from DB** in this implementation).
- `post_seed` (working_title, angle, pillar), `strategy_context`, optional `audience`.
- `options.allowed_formats`, `prefer_llm` (default false).

### Processing (step by step)

1. If **`prefer_llm` is false**, run **rule-based** logic first: concatenate lowercase fields (title, angle, narrative_arc, audience) and test regexes for question/poll vocabulary vs carousel vocabulary. Pick `QUESTION` or `CAROUSEL` if keyword matches **and** format is allowed; else default **`TEXT`**. If the chosen format is not allowed, fall back to **`TEXT`**. Return with **empty `secondary_options`** in this branch.
2. If **`prefer_llm` is true** (or rules path skipped): send system + user JSON (truncated ~12k) to **`deps.llm.completeChat`** with step **`format_decision`** (`config/models.yaml`), JSON mode.
3. Parse JSON; coerce `recommended_type` into allowed set; filter secondary options to allowed formats.

### Output

- `recommended_type`, `confidence`, `rationale`, `secondary_options[]`, `hook_suggestion`.

### Persistence, LLM, network

- **LLM:** optional (rules-only when `prefer_llm: false`).
- **No DB.**

---

## Summary table

| Tool | DB read | DB write | Embedding API | Chat LLM |
|------|---------|----------|---------------|----------|
| Source normalize | — | — | — | — |
| Document loader | Upload asset | — | — | — |
| Structure extractor | — | — | — | — |
| Semantic chunker | — | — | — | — |
| Chunk scorer | — | — | Optional (intent vs chunks) | — |
| Chunk embedding writer | Chunks | Chunks (`embedding*`) | Yes | — |
| Chunk summarizer | — | — | — | Yes |
| Section aggregator | — | — | — | Yes |
| Global synthesizer | — | — | — | Yes |
| Knowledge retriever | Chunks + doc (+ summaries) | — | Yes (query) | — |
| Document overview | Docs + chunk counts | — | — | — |
| Deep reader | Chunks (+ summaries) | — | — | — |
| Format decision | — | — | — | Optional |

---

## Persisting summarizer / synthesizer outputs (orchestrator responsibility)

The executors **`executeChunkSummarizer`** and **`executeGlobalSynthesizer`** return JSON only. To match the rest of the pipeline and tools that **read** summaries or `documentModelJson`:

- Use **`persistChunkSummary`** to insert into **`plan_knowledge_chunk_summaries`**.
- Use **`persistDocumentModelJson`** to update **`plan_knowledge_documents.document_model_json`**.

Agent2 **does not** automatically run these after the LLM calls; wiring belongs in the ingestion/orchestrator layer.
