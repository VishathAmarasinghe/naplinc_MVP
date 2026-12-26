# Agent2 tools — individual testing guide

Use this before wiring tools into agents: confirm each `execute*` behaves correctly with **your** `workspace_id` and **content plan id** (`plan_id` on knowledge rows equals `ContentPlan.id`).

**Spec reference:** `docs/CONTENT_PLANNING_TOOLS_IMPLEMENTATION_SPEC.md`  
**Exports:** `backend/src/modules/contentPlanning/agent2/index.ts`  
**Pure smoke script (synthetic data only):** from `backend/`, run  
`npx ts-node src/modules/contentPlanning/agent2/runAllToolSpecs.ts`

---

## 1. Prerequisites

| Requirement | Used by |
|-------------|---------|
| `DATABASE_URL` — DB reachable, migrations applied | All tools that use Prisma |
| `OPENAI_API_KEY` — set in app config (see `shared/config`) | Embedding + chat LLM tools |
| Real `workspace_id` and `plan_id` that already have knowledge rows **when testing DB-backed tools** | `chunkEmbeddingWriter`, `knowledgeRetriever`, `documentOverview`, `deepReader` |

**Dependency helper:** `createDefaultAgent2Deps()` from `./llm` gives `{ prisma, embedTexts, llm, embeddingModel, embeddingVersion }` aligned with production content planning config.

---

## 2. Discover IDs from your environment

Use **Prisma Studio** (safest for quoted column names):

```bash
cd backend && npx prisma studio
```

Browse:

| Goal | Model (Prisma) | Notes |
|------|------------------|--------|
| `workspace_id` | `Workspace` | Copy `id` |
| `plan_id` | `ContentPlan` | Copy `id` — this is what knowledge tables call `planId` |
| `document_id` | `PlanKnowledgeDocument` | Filter by `planId` + `workspaceId`; copy `id` |
| `chunk_id` | `PlanKnowledgeChunk` | Filter by `planId` + `workspaceId`; copy `id` |
| `fileId` for uploads | `WorkspaceUploadAsset` | Filter by `workspaceId`; copy `id` |

**Section id for `deepReader`:** read `metadataJson` on a chunk — look for `section_id` or `sectionId` (tool accepts either shape when matching).

**Recommended pipeline order for integration-style checks:**

1. `sourceNormalize` → `documentLoader` (inline / URL / file) → `structureExtractor` → `semanticChunker` → `chunkScorer` (no DB required except file path).
2. After chunks exist in DB: `chunkEmbeddingWriter` → then `knowledgeRetriever`, `documentOverview`, `deepReader`.
3. LLM-only on in-memory payloads: `chunkSummarizer` → `sectionAggregator` → `globalSynthesizer`.
4. `formatDecision` — no DB; optional LLM via `prefer_llm: true`.

---

## 3. How to run one tool from code

Create a small script under `backend/` (or use `ts-node` / `tsx` with path to your project’s `tsconfig`), import from the agent2 barrel, and call the matching `execute*` with inputs below.

**Pattern:**

```typescript
import {
  createDefaultAgent2Deps,
  executeKnowledgeRetriever, // example
} from "./src/modules/contentPlanning/agent2"; // adjust import path

async function main() {
  const deps = createDefaultAgent2Deps();
  const workspace_id = process.env.TEST_WORKSPACE_ID!;
  const plan_id = process.env.TEST_PLAN_ID!;

  const out = await executeKnowledgeRetriever(
    { workspace_id, plan_id, query: "your test query", top_k: 5 },
    deps
  );
  console.log(JSON.stringify(out, null, 2));
}

main().catch(console.error);
```

Run with env vars set (never commit secrets):

```bash
cd backend
TEST_WORKSPACE_ID="..." TEST_PLAN_ID="..." npx ts-node -r tsconfig-paths/register your-script.ts
```

Adjust `-r tsconfig-paths/register` and paths to match your repo’s existing backend scripts.

---

## 4. Per-tool test matrix

For each tool: **function**, **dependencies**, **what “good” looks like**, and **cases to try**.

Legend:

- **None** — no `deps` or only in-memory
- **Prisma** — `{ prisma }` or subset
- **Embed** — needs `embedTexts` + embedding metadata
- **LLM** — needs `llm.completeChat`

---

### 4.1 `executeSourceNormalize`

| | |
|---|---|
| **Deps** | None |
| **Purpose** | Turn notes + URL list + uploaded file ids into normalized `sources[]`. |

| # | Test case | Input idea | Expect |
|---|-----------|------------|--------|
| S1 | Happy path | `notes` non-empty, `urls` with `https://example.com`, `uploadedFileIds` with one fake id | `sources.length` ≥ 1; notes become a source; URL + file appear as sources |
| S2 | URL validation | Invalid URL string | `errors[]` entry with that `client_ref` |
| S3 | Empty notes | `notes: ""`, empty arrays | Valid structure; may yield empty or URL-only sources depending on other fields |

---

### 4.2 `executeDocumentLoader`

| | |
|---|---|
| **Deps** | `{ prisma }` for `stored_file`; optional same for consistency |
| **Purpose** | Resolve `NormalizedLocator` → plain text + metadata. |

| # | Test case | Input idea | Expect |
|---|-----------|------------|--------|
| D1 | Inline | `locator: { kind: "inline_text", text: "..." }`, `source_type`, `client_ref` | `success: true`, `text` matches (possibly truncated by `maxChars`) |
| D2 | Real URL | `locator: { kind: "url", url: "<public article>" }` | `success: true`, `metadata.char_count` > 0, optional `title` |
| D3 | Bad URL / network | Unreachable URL | `success: false`, `code` like `FETCH_FAILED` |
| D4 | Stored file | `locator: { kind: "stored_file", fileId: "<WorkspaceUploadAsset.id>" }` | `success: true` if asset exists and extraction works |
| D5 | Missing asset | Random UUID for `fileId` | `success: false`, `code: ASSET_NOT_FOUND` |

---

### 4.3 `executeStructureExtractor`

| | |
|---|---|
| **Deps** | None |
| **Purpose** | Headings / sections with char ranges. |

| # | Test case | Input | Expect |
|---|-----------|-------|--------|
| T1 | Markdown headings | Text with `#` / `##` | `sections.length` ≥ 1, ranges inside `text.length` |
| T2 | Plain blob | No headings | May yield one section or empty — assert `full_text_sha256` stable for same text |

---

### 4.4 `executeSemanticChunker`

| | |
|---|---|
| **Deps** | None |
| **Purpose** | Split text into chunks using `sections` from structure extractor. |

| # | Test case | Input | Expect |
|---|-----------|-------|--------|
| C1 | Chain | Output of `executeStructureExtractor` + same `text` | `chunks.length` ≥ 1, char ranges consistent |
| C2 | Token bounds | `options.targetTokensMin` / `targetTokensMax` | Adjust chunk sizes (spot-check `approx_tokens`) |

---

### 4.5 `executeChunkScorer`

| | |
|---|---|
| **Deps** | Optional **`createDefaultAgent2Deps()`** as **second argument** for `embedTexts` (OpenAI). |
| **Purpose** | Rank chunks vs pooled **user_context**; **embedding_intent** = cosine(user-intent, chunk) + density + section boost; **heuristic_only** = keyword + density (no API). |

| # | Test case | Input | Expect |
|---|-----------|-------|--------|
| R1 | Embedding path | Pass `deps`, rich `user_context` | `selection_reason` includes `mode=embedding_intent`; `signals.embedding_similarity` set per chunk when embeds succeed |
| R2 | Heuristic / CI | `options.mode: "heuristic_only"` or omit `deps` | No embedding calls; `selected_chunk_ids` still non-empty for typical text |
| R3 | `topPercent` | e.g. `0.2` | Fewer ids than default |
| R4 | Irrelevant topic | Weak `user_context` | Scores drop vs aligned topic; ranking still deterministic |

### 4.6 `executeChunkEmbeddingWriter`

| | |
|---|---|
| **Deps** | `Pick<Agent2Deps, "prisma" \| "embedTexts" \| "embeddingModel" \| "embeddingVersion">` — use `createDefaultAgent2Deps()` |
| **Purpose** | Embed chunk texts and persist `embedding` JSON on `PlanKnowledgeChunk`. |

| # | Test case | Input | Expect |
|---|-----------|-------|--------|
| E1 | Real rows | `plan_id`, `workspace_id`, `chunk_ids` from Studio for that plan | `updated[]` with `dim` matching embedding model |
| E2 | Wrong plan | Valid chunk id but wrong `plan_id` | That id in `skipped` with `reason: not_found` |
| E3 | Idempotent | `skip_if_version_matches: true` (default), run twice | Second run `skipped` with `already_version` for same chunks |
| E4 | Force re-embed | `skip_if_version_matches: false` | New embedding written |
| E5 | Bad id | Random UUID | `skipped: not_found` |

**Requires:** `OPENAI_API_KEY` for embeddings API.

---

### 4.7 `executeChunkSummarizer`

| | |
|---|---|
| **Deps** | `{ llm }` — use `createDefaultAgent2Deps()` |
| **Purpose** | One chunk → summary + key points (JSON from model). |

| # | Test case | Input | Expect |
|---|-----------|-------|--------|
| M1 | Real paragraph | `chunk_id` any string, `chunk_text` from your corpus | `summary` non-empty; `key_points` array |
| M2 | Focus bullets | `instructions.focusBullets` | Points reflect focus |
| M3 | Long text | `chunk_text` > 12k chars | Tool slices to 12000 — still returns structure |

---

### 4.8 `executeSectionAggregator`

| | |
|---|---|
| **Deps** | `{ llm }` |
| **Purpose** | Merge multiple chunk summaries into one section model. |

| # | Test case | Input | Expect |
|---|-----------|-------|--------|
| A1 | Two chunks | `chunk_summaries` with 2 items from M1 | `summary`, `insights`, `importance` in range |
| A2 | Empty summaries | Edge case | Model still returns JSON shape |

---

### 4.9 `executeGlobalSynthesizer`

| | |
|---|---|
| **Deps** | `{ llm }` — uses step `document_summary` (`config/models.yaml`) |
| **Purpose** | Document-level themes / strategic_signals / `content_value`. |

| # | Test case | Input | Expect |
|---|-----------|-------|--------|
| G1 | Multi-section | `section_models` built from A1 outputs | `themes`, `global_summary`, `content_value` in `low \| medium \| high` |
| G2 | Single section | One entry in `section_models` | Still valid JSON-like output |

---

### 4.10 `executeKnowledgeRetriever`

| | |
|---|---|
| **Deps** | `prisma` + `embedTexts` + embedding metadata |
| **Purpose** | Query embedding vs stored chunk embeddings (cosine similarity). |

| # | Test case | Input | Expect |
|---|-----------|-------|--------|
| K1 | Embedded corpus | `workspace_id`, `plan_id`, specific `query`, `top_k: 5` | `hits.length` > 0, `empty_reason: null`, similarities ≥ `min_similarity` |
| K2 | No chunks for plan | Wrong `plan_id` | `empty_reason: NO_EMBEDDINGS` (no rows) |
| K3 | Chunks but no vectors | Chunks exist, none embedded | `hits` empty, `empty_reason: FILTER_OR_THRESHOLD` |
| K4 | Filter docs | `filters.document_ids: [<PlanKnowledgeDocument.id>]` | Only chunks from that document |
| K5 | Strict similarity | `options.min_similarity: 0.5` | Possibly empty hits |

**Requires:** chunks with non-null `embedding` for K1; run `executeChunkEmbeddingWriter` first.

---

### 4.11 `executeDocumentOverview`

| | |
|---|---|
| **Deps** | `{ prisma }` only |
| **Purpose** | List documents for plan + parse `documentModelJson` + embedding stats. |

| # | Test case | Input | Expect |
|---|-----------|-------|--------|
| O1 | Populated plan | `workspace_id`, `plan_id` | `documents[]` with stats; `embedding_ready_chunks` ≤ `chunk_total` |
| O2 | Empty plan | New plan with no documents | `documents: []` |
| O3 | Cap | Many docs, `max_documents: 2` | `documents_truncated: true` when applicable |

---

### 4.12 `executeDeepReader`

| | |
|---|---|
| **Deps** | `{ prisma }` |
| **Purpose** | Concatenate chunk text for one document + selector (section or title). |

| # | Test case | Input | Expect |
|---|-----------|-------|--------|
| DR1 | By section | `selector: { type: "section_id", section_id: "<from metadataJson>" }` | `success: true`, `text` non-empty |
| DR2 | By title | `selector: { type: "title_contains", substring: "Intro" }` | Matching section text |
| DR3 | No chunks | Wrong `document_id` | `success: false`, `code: NO_CHUNKS` |
| DR4 | Summaries | `append_chunk_summaries: true` | `chunk_summaries` populated when summary rows exist |

---

### 4.13 `executeFormatDecision`

| | |
|---|---|
| **Deps** | `{ llm }` only when `prefer_llm: true`; otherwise rules only |
| **Purpose** | Recommend TEXT / CAROUSEL / QUESTION. |

| # | Test case | Input | Expect |
|---|-----------|-------|--------|
| F1 | Rules: carousel keywords | `post_seed` / `strategy_context` with “carousel”, `prefer_llm: false` | `recommended_type: CAROUSEL` if allowed |
| F2 | Rules: question | “poll”, “which” | `QUESTION` when allowed |
| F3 | LLM path | `prefer_llm: true` | Uses OpenAI JSON; still constrained by `allowed_formats` |
| F4 | Restrict formats | `allowed_formats: ["TEXT"]` | Only TEXT |

---

## 5. Quick checklist before agents

- [ ] Pure chain: S → D (inline) → T → C → R runs without errors.
- [ ] URL loader works on a real link you care about.
- [ ] Optional: file loader with a real `WorkspaceUploadAsset` id.
- [ ] For your `plan_id`: `documentOverview` returns expected doc count.
- [ ] `chunkEmbeddingWriter` updates at least one chunk; re-run sees skip.
- [ ] `knowledgeRetriever` returns hits for an on-topic query.
- [ ] `deepReader` returns text for one `document_id` + section selector.
- [ ] One LLM tool (`chunkSummarizer` or `formatDecision` with rules) succeeds with your API key.

---

## 6. Troubleshooting

| Symptom | Things to check |
|---------|------------------|
| `OPENAI_NOT_CONFIGURED` / embedding failures | `OPENAI_API_KEY` and config wiring |
| `not_found` on embedding writer | `chunk_ids` belong to same `plan_id` and `workspace_id` as in DB |
| Retriever always empty | Embeddings missing — run embedding writer; or lower `min_similarity` |
| `NO_CHUNKS` in deep reader | Wrong `document_id` or ingestion never created chunks |
| File loader fails | Asset exists; MIME supported by `extractAssetText` |

---

## 7. Related files

| File | Role |
|------|------|
| `contracts.ts` | Input/output types for every tool |
| `tools/*.tool.ts` | One executor per tool |
| `llm.ts` | `createDefaultAgent2Deps()` |
| `persistence.ts` | Optional DB writes after summarizer / global synthesizer |
| `runAllToolSpecs.ts` | Minimal non-Jest assertions for pure tools only |
