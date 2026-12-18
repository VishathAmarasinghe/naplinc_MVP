# Generate From Documents — Backend Architecture

**Status:** Design proposal  
**Audience:** Engineering (Node API, Python/ML, frontend)  
**Related:** `content_repurpose_fileUpload.txt`, `docling.txt`, frontend `DocumentsRepurposeView`, Agent2 (`backend/src/modules/contentPlanning/agent2/`)

---

## 1. Executive summary

**Generate From Documents** is not a file uploader, a chatbot, or a post generator in isolation. It is a **workspace-scoped content intelligence pipeline**:

1. User uploads up to 3 documents.
2. Backend builds a **durable understanding layer** (themes, insights, angles, retrievable chunks).
3. User **explores** via guided chat (RAG, document-grounded only).
4. User **generates** a LinkedIn post using the existing post-generation stack, enriched with brief + retrieved context.

**Docling** is the right extraction engine for PDF layout, tables, DOCX/PPTX, OCR, and structure-aware chunking — but it **must run in Python**, not inside the Node process.

**Recommended approach:** a **Python Docling worker service** (HTTP API) called by the **Node backend**, which owns auth, persistence, LLM orchestration, jobs, and SSE to the frontend. Reuse Naplinc Agent2 tools and `PostGenerationRun` wherever possible instead of building parallel intelligence logic.

---

## 2. Why Docling cannot live in Node (and what that implies)

| Constraint | Implication |
|------------|-------------|
| Docling is Python (`pip install docling`) with PyTorch/OCR optional extras | No stable in-process binding for Express |
| Default PDF pipeline uses layout models (Heron), OCR engines, optional VLM | Heavy CPU/RAM; needs isolated process or container |
| `HybridChunker` depends on HuggingFace/OpenAI tokenizers in Python | Chunk boundaries should be produced in the same runtime as conversion |
| Docling outputs `DoclingDocument` (structured JSON) + Markdown export | Node should **store** and **index**, not re-parse layout |

**Do not:**

- Shell out to `python -c` from Node per request in production (cold start, no backpressure, hard to observe, security surface).
- Reimplement Docling parsing in Node with `pdf.js-extract` only (you already have this in `contentPlanning.ingestion.ts` — it loses tables, reading order, OCR, PPTX).
- Call Docling synchronously inside an HTTP request (analysis will exceed timeouts for real PDFs).

**Do:**

- Treat Docling as a **specialized extraction microservice**.
- Run analysis as a **background job** with **SSE progress** (matches frontend `DocumentsAnalysisProgress` and agent pipeline UX).

---

## 3. High-level system architecture

```mermaid
flowchart TB
  subgraph client [Frontend Next.js]
    UI[Documents Repurpose UI]
  end

  subgraph node [Node Backend Express]
    API[contentRepurpose module]
    Jobs[Job runner / SSE]
    Intel[Agent2 LLM pipeline]
    PG[postGeneration module]
    DB[(PostgreSQL)]
    Store[(Upload storage)]
  end

  subgraph python [Docling Worker Python]
    DC[DocumentConverter]
    HC[HybridChunker]
    API_PY[FastAPI HTTP]
  end

  UI -->|REST + SSE| API
  API --> Jobs
  Jobs -->|HTTP convert+chunk| API_PY
  API_PY --> DC --> HC
  Jobs --> Intel
  Intel --> DB
  API --> PG
  PG --> DB
  API --> Store
  Jobs --> Store
```

### Responsibility split

| Layer | Owns |
|-------|------|
| **Frontend** | Phases: upload → analyze → intelligence → generate; post brief; immersive agent UI |
| **Node API** | Auth, workspace isolation, uploads, job state, SSE, LLM agents, embeddings, chat, post generation |
| **Docling worker** | Format detection, conversion, layout/OCR, `DoclingDocument` JSON, Markdown export, **structure-aware chunks** |
| **PostgreSQL** | Sessions, documents, chunks, embeddings (JSON today), understanding snapshot, chat, `PostGenerationRun` |

---

## 4. Docling integration options (critical comparison)

### Option A — Python sidecar with REST API (recommended)

**Pattern:** `docling-service` container exposes `POST /v1/convert` and `POST /v1/chunk`.

**Pros**

- Production-grade isolation (memory, CPU, crashes).
- Independent scaling (e.g. 2 Node replicas, 1 GPU Docling replica).
- Clear contract: file in → `{ markdown, doclingDocument, chunks[] }` out.
- Aligns with Docling’s documented `DocumentConverter` + `HybridChunker` flow.

**Cons**

- Another service to deploy and monitor.
- Network hop + serialization of large JSON.

**Verdict:** **Default choice** for Naplinc.

---

### Option B — Docling MCP server (agent tooling)

Docling advertises an **MCP server** for agentic apps.

**Pros**

- Good for experimentation and internal tools.
- Standard tool interface for LangChain-style agents.

**Cons**

- MCP is a poor fit for **batch multi-file ingest** with strict latency SLAs.
- Harder to version, load-balance, and apply workspace auth than REST.
- Your production path is Express + Prisma, not an MCP-only host.

**Verdict:** Optional for **dev/debug**, not the primary production ingestion path.

---

### Option C — Queue worker in Python (no HTTP)

**Pattern:** Node enqueues job → Python consumer (Celery/RQ/Redis) → writes results to DB/S3.

**Pros**

- Natural for long PDFs; no HTTP timeout issues.

**Cons**

- Requires **Redis** (or similar) — your backend today uses **Postgres-backed** job patterns (`contentPlanning.queue.ts`), not BullMQ.
- More moving parts than A for MVP.

**Verdict:** **Phase 2** if analysis volume grows; start with A + Node job runner.

---

### Option D — Managed Docling / third-party parsing API

**Pros:** No ML ops.  
**Cons:** Data residency, cost, less control over chunk metadata.  
**Verdict:** Fallback if self-hosting Docling is too heavy; not aligned with “local execution for sensitive data” in Docling’s feature set.

---

## 5. Recommended Docling worker design

### 5.1 Stack

- **Python 3.11+**
- `docling` (+ extras as needed: `rapidocr` or `tesserocr` for scanned PDFs)
- **FastAPI** + **Uvicorn**
- Optional: `docling-core[chunking-openai]` if chunk tokenization must match OpenAI embeddings

### 5.2 HTTP contract (v1)

#### `POST /v1/health`

Liveness for orchestration.

#### `POST /v1/convert`

**Input (multipart or JSON with signed URL):**

```json
{
  "jobId": "uuid",
  "files": [
    {
      "fileId": "uuid",
      "filename": "report.pdf",
      "mimeType": "application/pdf",
      "storagePath": "/data/uploads/ws/abc/report.pdf"
    }
  ],
  "options": {
    "doOcr": true,
    "ocrEngine": "rapidocr",
    "exportMarkdown": true,
    "exportDoclingJson": true
  }
}
```

**Output (per file):**

```json
{
  "fileId": "uuid",
  "success": true,
  "metadata": {
    "pageCount": 12,
    "title": "Q4 Report",
    "languageGuess": "en",
    "parser": "docling",
    "warnings": []
  },
  "markdown": "# Q4 Report\n...",
  "doclingDocument": { },
  "charCount": 45230
}
```

Use **shared volume** or object storage path so the worker reads the same bytes Node stored via `WorkspaceUploadAsset`.

#### `POST /v1/chunk`

**Input:**

```json
{
  "fileId": "uuid",
  "doclingDocument": { },
  "chunker": "hybrid",
  "tokenizer": "openai",
  "model": "gpt-4o",
  "maxTokens": 512,
  "mergePeers": true,
  "repeatTableHeader": true
}
```

**Output:**

```json
{
  "chunks": [
    {
      "chunkIndex": 0,
      "text": "...",
      "contextualizedText": "...",
      "tokenCount": 487,
      "metadata": {
        "headings": ["Executive Summary"],
        "elementTypes": ["paragraph"],
        "pageNumbers": [1, 2]
      }
    }
  ]
}
```

**Important:** Prefer `contextualizedText` from `HybridChunker.contextualize(chunk)` for embedding — this is what Docling documents for RAG quality.

### 5.3 Docling features to enable (from `docling.txt`)

| Feature | Use in Naplinc |
|---------|----------------|
| Multi-format parsing (PDF, DOCX, PPTX, MD, TXT, images) | Matches frontend accept list |
| Advanced PDF layout + tables | Better insights than `pdf.js-extract` |
| `HybridChunker` | Primary chunker; token-aware, heading-aware |
| `HierarchicalChunker` | Alternative for debugging / smaller docs |
| OCR extras (`rapidocr`, `tesseract`) | Scanned PDFs; surface clear user error if OCR off and no text |
| `export_to_markdown()` | Human-readable fallback + LLM-friendly input |
| Lossless Docling JSON | Store in `documentModelJson` for re-chunking without re-parse |
| Local execution | Keeps customer documents in your VPC |

**Defer to v2:** VLM pipeline (`granite_docling`), ASR (audio), XBRL, MCP server.

### 5.4 Performance and sizing

- Expect **10–90+ seconds per PDF** depending on pages, OCR, CPU.
- Set worker **memory limit** ≥ 4 GB for typical PDFs; more if VLM enabled later.
- **Concurrency:** 1–2 parallel conversions per worker process (GPU/VLM even lower).
- Node should enforce **max 3 files**, **25 MB each** (already in frontend constants).

---

## 6. Node backend module structure

Proposed location:

```text
backend/src/modules/contentRepurpose/
  contentRepurpose.routes.ts
  contentRepurpose.controller.ts
  contentRepurpose.service.ts
  contentRepurpose.validation.ts
  contentRepurpose.types.ts
  contentRepurpose.jobs.ts          # job state + SSE
  contentRepurpose.ingestion.ts     # orchestrates Docling + persist
  prompts/repurposePrompts.ts       # LinkedIn creator persona + tool workflow
  intelligence/mergeSessionUnderstanding.ts
  agents/repurposeFileAnalyst.agent.ts
  agents/repurposeChat.agent.ts
  tools/*.tool.ts                 # one execute* per file
  contentRepurpose.chat.ts          # RAG chat
  contentRepurpose.generate.ts      # bridge to postGeneration
  clients/
    docling.client.ts               # HTTP client, retries, timeouts
```

Register routes under:

`/api/workspaces/:workspaceId/content-repurpose/...`

---

## 7. Data model (Prisma)

Today, knowledge is **plan-scoped** (`PlanKnowledgeDocument`, `PlanKnowledgeChunk`). Content repurpose is **workspace-scoped** and **not tied to a content plan**. Add dedicated tables (names illustrative):

### 7.1 Core entities

```prisma
enum ContentRepurposeSessionStatus {
  UPLOADING
  ANALYZING
  READY
  FAILED
  ARCHIVED
}

model ContentRepurposeSession {
  id            String   @id @default(uuid())
  workspaceId   String
  userId        String
  status        ContentRepurposeSessionStatus
  title         String?                    // optional user label
  saveToWorkspace Boolean @default(true)
  understandingJson Json?                  // dashboard: themes, insights, angles, summary
  analysisError     String?  @db.Text
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  workspace Workspace @relation(...)
  user      User      @relation(...)
  files     ContentRepurposeFile[]
  chunks    ContentRepurposeChunk[]
  chatMessages ContentRepurposeChatMessage[]
  postRuns  PostGenerationRun[]           // optional FK from run.intake
}

model ContentRepurposeFile {
  id          String @id @default(uuid())
  sessionId   String
  workspaceId String
  assetId     String?                      // WorkspaceUploadAsset when saved
  filename    String
  mimeType    String
  sizeBytes   Int
  sortOrder   Int
  parseStatus String                       // pending|parsing|parsed|failed
  parseError  String?  @db.Text
  pageCount   Int?
  markdown    String?  @db.Text           // optional; large → object storage
  doclingJson Json?                        // DoclingDocument export
  metadataJson Json?
  createdAt   DateTime @default(now())

  session ContentRepurposeSession @relation(...)
  asset   WorkspaceUploadAsset?   @relation(...)
  chunks  ContentRepurposeChunk[]
}

model ContentRepurposeChunk {
  id               String @id @default(uuid())
  sessionId        String
  workspaceId      String
  fileId           String
  chunkIndex       Int
  text             String @db.Text
  contextualizedText String? @db.Text
  tokenCount       Int
  embedding        Json?
  embeddingModel   String?
  embeddingDim     Int?
  metadataJson     Json?                  // headings, pages, element types
  score            Float?                   // from chunkScorer
  summary          String?  @db.Text        // from chunkSummarizer
  createdAt        DateTime @default(now())

  session ContentRepurposeSession @relation(...)
  file    ContentRepurposeFile    @relation(...)

  @@unique([fileId, chunkIndex])
}

model ContentRepurposeChatMessage {
  id          String @id @default(uuid())
  sessionId   String
  workspaceId String
  role        String                 // user|assistant
  content     String @db.Text
  citationsJson Json?                // chunk ids used
  createdAt   DateTime @default(now())

  session ContentRepurposeSession @relation(...)
}
```

### 7.2 Storage strategy for large artifacts

| Artifact | Where |
|----------|--------|
| Original file | Existing `uploads/` + `WorkspaceUploadAsset.url` |
| Docling JSON (>1 MB) | S3/MinIO path `repurpose/{sessionId}/{fileId}/docling.json` |
| Markdown | DB if &lt; 256 KB else object storage |
| Embeddings | `ContentRepurposeChunk.embedding` JSON (same as plan chunks today) |

### 7.3 Link to post generation

On **Generate**, create a `PostGenerationRun` with intake shaped for your existing normalizer:

```json
{
  "source": "content_repurpose_documents",
  "sessionId": "uuid",
  "idea": "<composed instruction from post brief>",
  "tone": "professional",
  "length": "medium",
  "audienceTags": ["B2B founders"],
  "transformationIntent": "Thought leadership",
  "repurposeContext": {
    "themes": [],
    "insights": [],
    "brief": { "direction": "...", "items": [] },
    "retrievedChunkIds": []
  }
}
```

Extend `postGeneration.normalize.ts` / `postGeneration.intake.ts` to pass repurpose context into the **brief** and **writer** agents. Stream via existing `consumePostGenerationStream` (frontend already uses `TextPostAgentPipelineView`).

---

## 8. End-to-end pipelines

### 8.1 Phase 1 — Upload

**Reuse:** existing workspace upload endpoint that creates `WorkspaceUploadAsset`.

**New:** `POST .../content-repurpose/sessions`  
- Creates `ContentRepurposeSession` (`UPLOADING`).  
- `POST .../sessions/:id/files` attaches 1–3 assets (or multipart upload).

**Validation**

- Max 3 files, 25 MB each.
- MIME allowlist aligned with Docling + frontend: PDF, DOCX, PPTX, TXT, MD, RTF.

---

### 8.2 Phase 2 — Analyze (async job + SSE)

**Endpoint:** `POST .../sessions/:id/analyze`  
**Stream:** `GET .../sessions/:id/analyze/stream` (SSE)

**Job steps** (map 1:1 to frontend analysis UI):

| Step ID (SSE) | Work |
|---------------|------|
| `processing` | Docling `convert` per file |
| `chunking` | Docling `chunk` + `embedTextsWithRetry` + `sectionKey` on each row |
| `themes` | **Per-file LangChain ReAct agent** (`repurposeFileAnalyst`) — outline → retrieve → selective read → `submit_file_understanding`; SSE `detail.fileIndex/fileCount/filename` |
| `insights` | `mergeSessionUnderstanding` → `understandingJson` |
| `knowledge` | Chunk summaries already on rows if agent used `summarize_chunks`; mark `READY` |

**Node orchestration (implemented in `contentRepurpose.ingestion.ts`)**

```ts
// Docling + embed (unchanged)
for (const file of parsedFiles) { convert; chunk; persist chunks + embeddings + sectionKey }

const fileModels: FileUnderstanding[] = [];
for (const [i, file] of parsedFiles.entries()) {
  emitStep("themes", "started", { fileIndex: i + 1, fileCount, filename });
  const agent = createRepurposeFileAnalystAgent({ workspaceId, sessionId, fileId, filename });
  const { understanding } = await invokeRepurposeFileAnalystAgent(agent, file.id, file.filename);
  await persist documentModelJson;
  fileModels.push(understanding);
  emitStep("themes", "completed", { fileIndex, fileCount, filename });
}

emitStep("insights", "started");
const understanding = await mergeSessionUnderstanding(fileModels);
emitStep("insights", "completed");
emitStep("knowledge", "completed");
```

**Repurpose tools** (`backend/src/modules/contentRepurpose/tools/*.tool.ts` — one `execute*` per file, Agent2-style):

| Tool | Role |
|------|------|
| `executeFileOutline` | Deterministic TOC from chunk headings |
| `executeRepurposeKnowledgeRetriever` | Vector search (no embeddings in LLM context) |
| `executeRepurposeDeepReader` | Bounded section read |
| `executeRepurposeChunkWindowReader` | Index window read |
| `executeRepurposeChunkSummarizer` | Wraps Agent2 `chunkSummarizer`; persists `summaryJson` |
| `executeSessionFilesOverview` | Chat catalog of file models |

**Chat / generate:** `repurposeChat.agent.ts` (ReAct); generate uses `executeRepurposeKnowledgeRetriever` for excerpts.

**Not used for analyze:** full Agent2 batch pipeline, single-LLM `buildDocumentUnderstanding` on full markdown.

**Replace:** `executeDocumentLoader` + `executeSemanticChunker` when Docling succeeds (Docling HybridChunker owns chunking).

---

### 8.3 Phase 3 — Intelligence dashboard

**Endpoint:** `GET .../sessions/:id/understanding`

Returns:

```json
{
  "summary": "…",
  "themes": ["…"],
  "insights": ["…"],
  "angles": ["…"],
  "fileCount": 3,
  "status": "READY"
}
```

Produced once at end of analyze job; no extra LLM call on read.

---

### 8.4 Phase 4 — Chat (document-grounded)

**Endpoints:**

- `POST .../sessions/:id/chat` — single JSON response (legacy / fallback)
- `POST .../sessions/:id/chat/stream` — **SSE** (`assistant_delta`, `tool_call_*`, `done`)

**Flow**

1. Append user message.
2. ReAct agent with `retrieve_in_session`, `read_section`, `get_session_files_overview`.
3. Stream tokens via LangChain `streamEvents` while tools run.
4. Store assistant message + `citationsJson` on `done`.

**Post brief:** `POST .../sessions/:id/brief/items` — server-side brief CRUD mirroring frontend `PostBrief` (or sync full brief in one PATCH).

---

### 8.5 Phase 5 — Generate LinkedIn post

**Endpoint:** `POST .../sessions/:id/generate`  
**Stream:** Reuse `postGeneration` SSE (`consumePostGenerationStream`).

**Flow**

1. Merge instruction + brief + intent + settings from body.
2. Retrieve top-k chunks (scorer + embeddings).
3. Create `PostGenerationRun` with `source: content_repurpose_documents`.
4. Run existing pipeline with augmented prompts (writer sees retrieved excerpts + understanding).
5. Return `runId` for `TextPostEditorPreviewView`.

**Critical:** This gives you **real** `runId`, autosave, and quality review — replacing the current frontend mock `nanoid` run id.

---

## 9. API surface (summary)

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/sessions` | Create session |
| POST | `/sessions/:id/files` | Attach uploads |
| POST | `/sessions/:id/analyze` | Start analyze job |
| GET | `/sessions/:id/analyze/stream` | SSE progress |
| GET | `/sessions/:id` | Session + status |
| GET | `/sessions/:id/understanding` | Dashboard payload |
| GET/PATCH | `/sessions/:id/brief` | Post brief |
| POST | `/sessions/:id/chat` | Chat turn (non-streaming) |
| POST | `/sessions/:id/chat/stream` | Chat turn (SSE) |
| GET | `/sessions/:id/understanding` | Dashboard understanding only |
| DELETE | `/sessions/:id` | Delete session |
| POST | `/sessions/:id/generate` | Start post generation (SSE) |
| DELETE | `/sessions/:id` | Archive / cleanup |

All routes workspace-scoped + `assertWorkspaceAccess`.

---

## 10. Job orchestration and reliability

### MVP (fits current Naplinc patterns)

- **Postgres job row** on `ContentRepurposeSession` (`analysisJobId`, `analysisStartedAt`, `analysisStep`, `analysisProgress`).
- In-process async runner (same pattern as content plan enqueue without Redis).
- SSE subscribed to DB polling or in-memory event bus per session.

### Production hardening (phase 2)

- **Redis + BullMQ** (or Graphile Worker) for analyze jobs.
- Idempotent Docling calls (`jobId` + `fileId` dedupe).
- Dead-letter queue for failed parses.
- Retry with exponential backoff on Docling 503/timeouts.

### Failure modes

| Failure | User-facing behavior |
|---------|----------------------|
| Docling down | Analyze fails with “Document processing unavailable”; keep raw uploads |
| OCR needed but disabled | Per-file warning: “Scanned PDF — enable OCR or upload text-based PDF” |
| One of 3 files fails | Partial success: session `READY` with 2 files + warning banner |
| LLM rate limit | Step retries; SSE “insights” delayed |

---

## 11. Security and compliance

- **Workspace isolation** on every query (`workspaceId` + session ownership).
- **No cross-session retrieval** in chat/generate.
- Files only accessible via signed paths or internal Docker volume — Docling worker **not** public internet.
- **PII / retention:** optional TTL job to delete `doclingJson` + chunks after N days.
- **Auth between Node ↔ Docling:** shared secret header `X-Internal-Token` + network policy (Docker internal network).
- Virus scanning: optional ClamAV hook on upload before Docling.

---

## 12. Deployment

### docker-compose addition (dev)

```yaml
docling-worker:
  build: ./services/docling-worker
  volumes:
    - ./backend/uploads:/data/uploads:ro
  environment:
    - DOCLING_MAX_CONCURRENCY=1
  deploy:
    resources:
      limits:
        memory: 6G
  healthcheck:
    test: ["CMD", "curl", "-f", "http://localhost:8080/v1/health"]
```

Node env:

```env
DOCLING_SERVICE_URL=http://docling-worker:8080
DOCLING_REQUEST_TIMEOUT_MS=300000
DOCLING_INTERNAL_TOKEN=...
```

### Production

- Separate autoscaling group for CPU workers.
- Optional GPU node pool only if you enable VLM later.
- Object storage (S3) instead of local `uploads/` for multi-instance Node.

---

## 13. What to reuse vs build new

| Component | Reuse | Build new |
|-----------|-------|-----------|
| File upload | `WorkspaceUploadAsset` | Session file linkage |
| Plain text / legacy PDF | `extractAssetText` fallback | — |
| Chunk embeddings | `embedTextsWithRetry` | Session chunk table |
| LLM tools | Agent2 summarizer, scorer, retriever, synthesizer | Cross-doc merge helper |
| Post output | `postGeneration` pipeline + SSE | Intake extension for repurpose |
| Frontend pipeline UI | `TextPostAgentPipelineView`, `TextPostEditorPreviewView` | Wire real APIs |
| Docling | — | Python FastAPI service |

---

## 14. Implementation phases

### Phase 1 — MVP (ship end-to-end)

1. Prisma models + migrations.
2. Docling worker: `convert` + `chunk` for PDF/DOCX/PPTX/TXT/MD.
3. Analyze job + SSE (5 steps).
4. `understanding` JSON for dashboard.
5. Generate → real `PostGenerationRun` + stream.
6. Chat with SSE streaming (`/chat/stream`) + non-streaming fallback.
7. Session resume via `?session=<id>` + `GET /sessions/:id`.
8. Partial parse warnings in intelligence UI.

### Phase 2 — Quality and scale

1. OCR defaults for image-only PDFs.
2. Object storage for large JSON.
3. Redis job queue.
4. Chat SSE streaming.
5. pgvector (optional) if JSON embedding search is slow.

### Phase 3 — Advanced Docling

1. Table-heavy chunk tuning (`repeatTableHeader`, `omitHeaderOnOverflow`).
2. VLM pipeline for complex decks.
3. Re-chunk API without re-convert (from stored `doclingJson`).

---

## 15. Open decisions (need product/engineering sign-off)

1. **Session persistence:** Is a repurpose session a first-class saved artifact in the workspace library, or ephemeral until post is generated?
2. **Plan linkage:** Should repurpose chunks ever promote into `PlanKnowledgeDocument` when user also uses Content Planning?
3. **Embedding model:** Same as content planning (align `HybridChunker` tokenizer via `docling-core[chunking-openai]` + your OpenAI embedding model).
4. **Single vs multi-tenant Docling:** One shared worker vs per-tenant isolation for enterprise.
5. **Generate without analyze:** Block or allow degraded mode (raw text only)?

**Recommendation:** Require successful **analyze** before chat/generate; optional “quick extract” fallback only for TXT/MD.

---

## 16. Critical risks

| Risk | Mitigation |
|------|------------|
| Docling memory spikes on large PPTX | File size caps; worker memory limits; per-file timeout |
| Duplicate intelligence logic (Agent2 vs new prompts) | Repurpose tools + ReAct agents; Agent2 batch pipeline not used for analyze |
| Editor autosave fails (mock runId today) | Always create real `PostGenerationRun` on generate |
| Chunk/token mismatch | Configure Docling `HybridChunker` with same tokenizer family as embeddings |
| Long analyze with no feedback | SSE steps must emit within 2–3s (heartbeat + per-file progress) |

---

## 17. One-line architecture decision

**Run Docling in a dedicated Python service for conversion and structure-aware chunking; let the Node backend orchestrate jobs, persist knowledge, run Agent2 LLM tools, and hand off post creation to the existing `postGeneration` module with a repurpose-specific intake.**

---

## 18. Reference snippets

### Docling conversion (Python — from `docling.txt`)

```python
from docling.document_converter import DocumentConverter

converter = DocumentConverter()
doc = converter.convert(source_path).document
markdown = doc.export_to_markdown()
```

### Hybrid chunking with contextualized text (Python)

```python
from docling.chunking import HybridChunker

chunker = HybridChunker()  # configure tokenizer to match embedding model
for chunk in chunker.chunk(dl_doc=doc):
    text_for_embed = chunker.contextualize(chunk=chunk)
```

### Node client call (sketch)

```ts
const result = await doclingClient.convert({
  jobId: session.id,
  files: [{ fileId, storagePath, mimeType, filename }],
  options: { doOcr: true, exportMarkdown: true, exportDoclingJson: true },
});
```

---

## 19. Implementation status

| Component | Path | Status |
|-----------|------|--------|
| Docling worker (Python) | `services/docling-worker/` | **Implemented** — `/v1/health`, `/v1/convert`, `/v1/chunk` |
| Docker Compose service | `backend/docker-compose.yml` → `docling-worker` | **Configured** |
| Node `contentRepurpose` module | `backend/src/modules/contentRepurpose/` | **Implemented** — ReAct per-file analyst, tools, merge, chat agent |
| Repurpose tools (one file per tool) | `contentRepurpose/tools/*.tool.ts` | **Implemented** |
| Prisma session models | `ContentRepurposeSession`, files, chunks, chat | **Implemented** — run `npx prisma db push` for `outlineJson`, `documentModelJson`, `sectionKey`, `summaryJson` |
| Frontend API wiring | `frontend/services/contentRepurpose*.ts` | **Implemented** |

---

## 20. Related files in this repo

| Path | Relevance |
|------|-----------|
| `services/docling-worker/README.md` | Python service setup and API examples |
| `docling.txt` | Docling capabilities reference |
| `content_repurpose_fileUpload.txt` | Product flow and UX rules |
| `backend/src/modules/contentPlanning/contentPlanning.ingestion.ts` | Current Node parsers (to supersede for binaries) |
| `backend/src/modules/contentPlanning/agent2/` | LLM intelligence tools to reuse |
| `backend/src/modules/postGeneration/` | LinkedIn post pipeline + SSE |
| `frontend/.../documents/DocumentsRepurposeView.tsx` | Phase machine to wire to APIs |

---

*Document version: 1.0 — initial backend architecture for Generate From Documents with Docling.*
