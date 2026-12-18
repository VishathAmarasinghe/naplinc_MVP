# Plan-Based Multi-Agent RAG Implementation Plan (Content Planning)

**Document Purpose:** Define the full backend and platform implementation plan for plan-centric, streaming-first, multi-agent RAG that generates curated content plans (what to post, how many posts, sequencing, and rationale) from user-provided knowledge.

**Core Product Principle:** Workspace is the security boundary. Plan is the intelligence boundary.

---

## 1. Goals And Non-Negotiables

### 1.1 Product Goals

- Accept user inputs from planner flow (topic, goal, audience, notes, links, uploads).
- Build a knowledge base per plan (not globally mixed by default).
- Run specialized AI agents to produce a curated multi-post plan.
- Stream all progress and partial outputs to frontend for "live AI agents" experience.
- Persist all artifacts (intake, retrieval evidence, strategy, generated items, citations).

### 1.2 Non-Negotiables

- Plan-first retrieval scope (no cross-plan leakage).
- Workspace-level authorization on every operation.
- Streaming-first execution contract for all long-running AI operations.
- Deterministic structured outputs (JSON schema validation between agents).
- Citation traceability from generated post ideas to retrieved chunks.
- Multi-tenant internet-scale readiness (design for millions of users from day one).

### 1.3 Scale And Performance Principles (Millions Of Users)

- Async-first architecture: heavy work (parsing, chunking, embeddings, retrieval prep) runs in background workers, not request thread.
- Queue-based orchestration: durable job queues with retries, dead-letter handling, and priority lanes.
- Strict SLO targets:
  - time-to-first-stream-event: < 2 seconds
  - p95 retrieval latency: < 300 ms (plan-filtered query stage)
  - p95 end-to-end run latency target defined by plan size tier
- Backpressure and load shedding:
  - per-workspace concurrency caps
  - global queue depth thresholds
  - graceful degradation under overload
- Data-access efficiency:
  - plan-first filters at query root
  - aggressive indexing and pagination
  - avoid unbounded scans
- Cache where safe:
  - query embedding cache
  - retrieval result cache during active runs
  - document parse cache by content hash
- Horizontal scalability:
  - stateless API pods
  - independent worker pools (ingestion, embedding, planning)
  - autoscaling based on queue depth and latency
- Cost-performance controls:
  - model tiering by step criticality
  - token/chunk limits per run
  - runtime budget guards with early abort paths

---

## 2. Scope Boundaries

### 2.1 Workspace Boundary (Tenant/Security)

- All data rows carry `workspaceId`.
- API access is controlled via existing workspace membership checks.
- No asset/chunk can be read across workspace boundaries.

### 2.2 Plan Boundary (Context/Intelligence)

- Every planning run belongs to exactly one `planId`.
- Plan knowledge store is isolated by default (`planId` hard filter in retrieval).
- Workspace-level assets can be attached to a plan explicitly as "shared inputs."

### 2.3 Version Boundary

- Regeneration creates new plan run versions.
- Previous runs remain immutable and auditable.

---

## 3. End-To-End Runtime Flow

1. User creates a new plan from planner UI.
2. Backend creates `content_plan` and `content_plan_run` (`RUNNING`).
3. Knowledge ingestion starts:
   - notes persisted
   - links fetched/extracted
   - files parsed/OCR if needed
4. Text is normalized and chunked.
5. Embeddings are generated and stored.
6. Multi-agent planning pipeline executes:
   - intake -> retriever -> strategist -> planner -> critic -> finalizer
7. SSE continuously streams status and partial outputs.
8. Final curated plan and plan items are saved.
9. Run is marked `COMPLETED` and frontend shows final plan detail.

---

## 4. Agent Architecture

Each agent is a typed function: `InputSchema -> OutputSchema`.

### 4.1 Intake Agent

**Responsibility**
- Normalize and validate user brief.
- Resolve assumptions and defaults.

**Input**
- Plan intake payload (topic, goal, postCount, audience, notes summary).

**Output**
- `normalized_intake` (strict JSON).

### 4.2 Knowledge Ingestion Agent

**Responsibility**
- Convert notes/links/files into normalized documents.

**Input**
- Raw plan sources (text notes, URLs, uploaded files metadata).

**Output**
- `plan_knowledge_documents[]`.

### 4.3 Chunking Agent

**Responsibility**
- Segment extracted text into retrieval-optimized chunks.

**Input**
- Document text + metadata.

**Output**
- `plan_knowledge_chunks[]`.

### 4.4 Retriever Agent

**Responsibility**
- Retrieve most relevant chunks for planning objective.

**Input**
- Normalized intake + embeddings index (plan-scoped first).

**Output**
- Ranked chunk set with scores and citation IDs.

### 4.5 Strategy Agent

**Responsibility**
- Build high-level content strategy (pillars, format mix, sequencing rules).

**Input**
- Intake + retrieved evidence.

**Output**
- Strategy brief (pillars, themes, cadence, risks, opportunities).

### 4.6 Planner Agent

**Responsibility**
- Generate concrete post plan items with day/order/type/title/angle/description.

**Input**
- Strategy + evidence + post count constraints.

**Output**
- Draft `content_plan_items[]`.

### 4.7 Critic Agent

**Responsibility**
- Detect weak ideas, duplication, unsupported claims, imbalance.

**Input**
- Draft plan items + evidence map.

**Output**
- Revised plan items + critique report.

### 4.8 Finalizer Agent

**Responsibility**
- Produce final clean output object for API/frontend.

**Input**
- Revised items + metadata.

**Output**
- Final plan payload + citations + summary insights.

### 4.9 Agent Thought Process Contract (What UI Should Show)

For each agent, stream both:

1. **Action** (what is happening now)
2. **Reasoning summary** (why this step is needed)

The UI should present this as timeline narration, not raw logs.

#### Intake Agent

- Action: "Understanding your request and constraints"
- Reasoning summary: "We need a clear objective and post count before strategy."

#### Knowledge Ingestion Agent

- Action: "Collecting notes, links, and uploaded files"
- Reasoning summary: "The quality of sources directly affects plan quality."

#### Chunking Agent

- Action: "Splitting documents into semantic chunks"
- Reasoning summary: "Smaller focused chunks improve retrieval precision."

#### Retriever Agent

- Action: "Searching and ranking relevant evidence"
- Reasoning summary: "We prioritize chunks most aligned to topic, goal, and audience."

#### Strategy Agent

- Action: "Building a post strategy from retrieved evidence"
- Reasoning summary: "A balanced pillar mix prevents repetitive post ideas."

#### Planner Agent

- Action: "Creating concrete post items"
- Reasoning summary: "Each item maps to a strategic intent and audience need."

#### Critic Agent

- Action: "Reviewing ideas for quality and evidence support"
- Reasoning summary: "Unsupported or duplicate ideas reduce trust and usefulness."

#### Finalizer Agent

- Action: "Finalizing plan and citations"
- Reasoning summary: "Clear citations make outputs explainable and defensible."

---

## 5. Tools To Build (Agent Tooling Layer)

These are backend tools callable by agents (internally, not end-user UI tools).

### 5.1 `tool_parse_file`
- Parses PDF/DOCX/TXT/image OCR into text.
- Returns extraction confidence + extracted text + metadata.

### 5.2 `tool_fetch_link_content`
- Fetches URL content and strips boilerplate.
- Returns canonical text blocks + title + source URL.

### 5.3 `tool_chunk_text`
- Applies OpenAI tokenizer-aware chunking policy (token-aware split, overlap, metadata tagging).
- Returns ordered chunks with document references.

### 5.4 `tool_embed_chunks`
- Calls OpenAI embedding model and stores vectors.
- Returns chunk IDs + embedding status.

### 5.5 `tool_retrieve_chunks`
- Vector search with plan-first filter + optional shared workspace scope.
- Returns ranked chunk records.

### 5.6 `tool_score_plan_quality`
- Rule + model hybrid scoring for diversity, novelty, actionability.
- Returns scorecard and suggested fixes.

### 5.7 `tool_emit_stream_event`
- Standardized server event emitter for SSE.
- Every stage uses this tool for observable progress.

---

## 6. Chunking Design

### 6.1 Chunking Policy (Initial)

- Target size: 600-900 OpenAI tokens (tokenized with OpenAI-compatible tokenizer).
- Overlap: 80-120 tokens.
- Preserve section boundaries where possible.
- Keep chunk ordering deterministic per document.
- Default implementation: OpenAI-aware recursive split (paragraph -> sentence -> token window fallback).

### 6.2 Chunk Metadata

Each chunk stores:
- `workspaceId`
- `planId`
- `documentId`
- `chunkIndex`
- `text`
- `tokenCount`
- `embedding`
- `sourceType` (`note`, `link`, `file`, `image_ocr`)
- `sourceLabel` (filename or URL title)

### 6.3 Re-Chunking Rules

- Re-chunk only changed documents.
- Soft-delete old chunk set by version, keep history for audits.
- Regenerate embeddings for new chunk version only.

---

## 7. Storage And Data Model

## 7.1 Core Tables (Conceptual)

- `content_plans`
  - `id`, `workspaceId`, `createdById`, `topic`, `goal`, `postCount`, `status`, timestamps
- `content_plan_runs`
  - `id`, `planId`, `workspaceId`, `userId`, `status`, `intake`, `normalized`, `strategy`, `final`, `errorMessage`, timestamps
- `plan_knowledge_documents`
  - `id`, `planId`, `workspaceId`, `sourceType`, `sourceUrl`, `assetId`, `rawText`, `metadataJson`, timestamps
- `plan_knowledge_chunks`
  - `id`, `planId`, `workspaceId`, `documentId`, `chunkIndex`, `text`, `tokenCount`, `embedding`, `metadataJson`, timestamps
- `content_plan_items`
  - `id`, `planId`, `runId`, `sequence`, `title`, `type`, `description`, `status`, `citationsJson`, timestamps
- `agent_step_logs` (optional but recommended)
  - `id`, `runId`, `agentName`, `status`, `inputRef`, `outputRef`, `latencyMs`, `tokenUsage`, timestamps

### 7.2 Indexing Requirements

- `content_plan_runs`: `(planId, createdAt DESC)`
- `plan_knowledge_chunks`: `(planId, documentId, chunkIndex)`
- Vector index on chunk embeddings (pgvector index type aligned to metric used)
- `content_plan_items`: `(planId, sequence)`

### 7.3 Immutability Rules

- Run artifacts are immutable once run completes.
- User edits to plan items create updated plan item revision or patch record.

---

## 8. Retrieval Rules

### 8.1 Retrieval Scope Order

1. `planId = currentPlanId` (primary mandatory scope)
2. Optional explicitly attached shared workspace docs
3. Never search "all workspace" silently

### 8.2 Ranking Signals

- Embedding similarity
- Source quality weighting (manual notes can be high-priority)
- Freshness/recency
- Diversity penalty to avoid near-duplicate chunks

### 8.3 Citation Policy

- Every generated plan item must include supporting `chunkIds`.
- Critic agent flags unsupported items before finalization.

---

## 9. Streaming Contract (Always-On UX)

### 9.1 Transport

- Server-Sent Events (SSE), same style as current post generation stream.

### 9.2 Event Types (Unified)

- `run_started`
- `step_started`
- `step_progress`
- `agent_started`
- `agent_progress`
- `agent_output_delta`
- `agent_completed`
- `citation_map_updated`
- `step_completed`
- `warning`
- `error`
- `done`

### 9.2.1 Frontend Rendering Contract (Strict)

Backend must send structured JSON events only. No random/plain text status strings.

Baseline event envelope:

```json
{
  "type": "agent_step",
  "runId": "run_123",
  "workspaceId": "ws_123",
  "planId": "plan_123",
  "timestamp": "2026-04-29T10:00:00.000Z",
  "agent": "retriever",
  "label": "Searching knowledge base",
  "status": "running",
  "data": {}
}
```

Required typed events for UI:

- `agent_step`
  - `agent`, `label`, `status` (`running | completed | failed`)
- `retrieval_result`
  - `agent`, `documentsFound`, `chunksSelected`, `topSources[]`
- `agent_metric`
  - `agent`, `metricKey`, `metricValue`
- `final_answer_delta`
  - token/chunk streaming for generated plan text summaries
- `final_answer_done`
  - final assembled text or object
- `agent_reasoning_summary`
  - `agent`, `summary`, `confidence`, optional `assumptions[]`

Example events:

```json
{
  "type": "agent_step",
  "agent": "planner",
  "label": "Breaking down request",
  "status": "running"
}
```

```json
{
  "type": "retrieval_result",
  "agent": "retriever",
  "documentsFound": 12,
  "chunksSelected": 24
}
```

```json
{
  "type": "agent_step",
  "agent": "generator",
  "label": "Generating final answer",
  "status": "running"
}
```

```json
{
  "type": "agent_reasoning_summary",
  "agent": "retriever",
  "summary": "Using top-ranked chunks to reduce irrelevant context.",
  "confidence": "high",
  "assumptions": []
}
```

### 9.3 Event Payload Requirements

- Include `runId`, `workspaceId`, `planId`, `timestamp`.
- Include `agentName` for agent events.
- Include human-readable message for timeline UI.
- Include machine data object for frontend state updates.

### 9.4 Reliability Rules

- Emit heartbeat/progress every 1-3 seconds during long work.
- Persist critical artifacts before `*_completed` events.
- On error, emit `error` event with recoverable/non-recoverable code.

### 9.5 Dual Stream Strategy (SSE)

Use two concurrent logical streams (can be one SSE connection with typed events):

- Stream A: Agent events (timeline/state/progress/retrieval transparency)
- Stream B: Final output deltas (`final_answer_delta`) for live writing feel

Recommendation:

- Keep one SSE endpoint for simplicity.
- Separate by `type` so frontend routes to timeline store vs answer store.
- Never block timeline events while final output tokens stream.

---

## 10. Frontend UX Architecture (Agent Experience First)

This section defines how UI should present multi-agent execution so users trust RAG outputs.

### 10.1 Core Pattern: Agent Timeline

Main UI is a live timeline where each event represents one meaningful agent action.

Example timeline feed:

- Planner Agent -> Breaking down request
- Retrieval Agent -> Searching knowledge base
- Retrieval Agent -> Found 12 relevant documents
- Evaluator Agent -> Ranking results
- Generator Agent -> Writing response

Do not show generic "Thinking..." as the primary state.

### 10.2 Three-Layer UI Structure

#### Layer 1: High-Level Status (always visible)

Examples:

- "Generating content plan using 6 agents..."
- "Retrieving evidence and drafting post sequence..."

#### Layer 2: Agent Timeline (main body)

- Live updating event list.
- Shows start/progress/completion/failure per agent.
- Anchors user trust by making workflow observable.
- For major steps, show one-line reasoning summary immediately under the action row.

#### Layer 3: Expandable Details (hidden by default)

On expand:

- Retrieved chunks and source titles
- Relevance scores
- Tool inputs/outputs
- Citation mapping per generated item

Keep collapsed by default to avoid cognitive overload.

### 10.3 Visual Identity Per Agent

Each agent must have fixed icon, color, and display name.

- Planner: brain icon, purple
- Retriever: search icon, blue
- Evaluator/Critic: balance icon, orange
- Writer/Generator: pen icon, green
- Finalizer: check icon, teal

This makes the system feel orchestrated, not a single opaque bot.

### 10.4 Retrieval Transparency (Critical For RAG Trust)

Timeline must include retrieval-specific facts:

- "Found 8 documents"
- "Selected top 3 sources"
- "Using 22 chunks as evidence"

Optional expanded view:

- Source titles + origin type (note/link/file)
- matched snippet previews
- citation count per source

### 10.5 Frontend State Model

Suggested client stores:

- `runStateStore`
  - run metadata, overall status, elapsed time
- `timelineStore`
  - ordered event list and agent statuses
- `retrievalStore`
  - documents/chunks/sources/scores
- `answerStreamStore`
  - incremental generated summary/insight text
- `artifactStore`
  - final plan payload and citation map

### 10.6 SSE Handling Rules (Frontend)

- Parse every SSE frame as JSON.
- Validate event shape before rendering.
- Unknown event types go to debug log bucket (do not crash UI).
- Timeline updates must be idempotent.
- Reconnect logic should resume run by `runId` when possible.

### 10.7 UX States

- `idle`: no run started
- `starting`: run created, first events pending
- `running`: timeline active + deltas streaming
- `finalizing`: finalizer active, assembling output
- `completed`: final payload available
- `failed`: show error with retry/regenerate action

### 10.8 Initial Component Plan

- `AgentRunHeader` (Layer 1)
- `AgentTimeline` (Layer 2)
- `AgentTimelineItem` (typed row per event)
- `AgentDetailDrawer` (Layer 3 expandable details)
- `RetrievalEvidencePanel` (sources/chunks/scores)
- `GeneratedInsightStream` (final answer deltas)
- `AgentReasoningRow` (one-line "why" narrative per major step)

### 10.9 Narrated Timeline Script (Reference UX Copy)

This script is the expected user-facing flow style:

1. `Starting Nappy Agents...`
2. `Planner Agent -> Understanding your request`
   - Reasoning: `You asked for a clear plan with 3 posts; locking constraints first.`
3. `Knowledge Agent -> Found 3 source documents`
   - Reasoning: `Source coverage looks sufficient to create focused ideas.`
4. `Retriever Agent -> Fetching and ranking sources`
   - Reasoning: `Selecting high-signal chunks to keep plan relevant.`
5. `Chunking Agent -> Created 42 chunks`
   - Reasoning: `Chunking improves retrieval granularity and evidence matching.`
6. `Strategy Agent -> Building post framework`
   - Reasoning: `Balancing education, authority, and engagement post types.`
7. `Planner Agent -> Drafting 3 post ideas`
   - Reasoning: `Each idea maps to a distinct audience intent.`
8. `Critic Agent -> Reviewing overlap and weak claims`
   - Reasoning: `Removing duplicated angles and unsupported statements.`
9. `Finalizer Agent -> Finalizing your plan`
   - Reasoning: `Attaching citations and polishing actionability.`
10. `Done -> Your 3-post curated plan is ready`

Use this script style as a copywriting baseline across the UI.

---

## 11. API Plan

---

## 10. API Plan

- `POST /api/workspaces/:workspaceId/content-plans`
  - Create plan shell.
- `GET /api/workspaces/:workspaceId/content-plans`
  - List plans.
- `GET /api/workspaces/:workspaceId/content-plans/:planId`
  - Get plan + items.
- `POST /api/workspaces/:workspaceId/content-plans/:planId/runs/stream`
  - Start streaming generation run.
- `POST /api/workspaces/:workspaceId/content-plans/:planId/runs`
  - Non-stream fallback run endpoint.
- `GET /api/workspaces/:workspaceId/content-plans/:planId/runs/:runId`
  - Inspect run details.

---

## 12. Execution Phases

### Phase 0 - Contracts And Schema

- Finalize event schema and typed frontend event unions.
- Add plan/run/document/chunk/item tables and enums.
- Add migration + baseline indexes.

### Phase 1 - Plan Persistence + Streaming Skeleton

- Wire content plan endpoints.
- Implement run lifecycle (`PENDING -> RUNNING -> COMPLETED/FAILED`).
- Stream fake progress events to validate UI timeline and reconnection behavior.
- Implement 3-layer UI shell (header, timeline, expandable details).
- Add fixed visual identities for each agent.
- Add reasoning summary rendering row under major timeline steps.

### Phase 2 - Ingestion + Chunk + Embedding

- Implement notes/links/files extraction pipeline.
- Add chunking + embedding + vector retrieval.
- Persist citations and source metadata.

### Phase 3 - Multi-Agent Planning Pipeline

- Implement strategy/planner/critic/finalizer with strict schemas.
- Add retry/repair for schema failures.
- Stream partial outputs and final plan payload.
- Add retrieval transparency events and evidence panel.
- Add dual-stream rendering (timeline events + final answer deltas).
- Add agent reasoning summary events with confidence and assumptions.

### Phase 4 - Quality + Cost + Hardening

- Add quality scoring and regression test corpus.
- Add quota/cost guardrails and fallback model policy.
- Add detailed observability dashboards and run analytics.

---

## 13. Testing Strategy

### 12.1 Unit Tests

- Chunking determinism and overlap correctness.
- Retrieval filters enforce plan scope.
- Event builder validates payload schema.

### 12.2 Integration Tests

- End-to-end run from intake to final plan.
- Failure path (extract failure, embedding timeout, agent schema error).
- Stream event ordering and terminal `done/error`.
- Timeline rendering with out-of-order or duplicate events.
- Retrieval transparency render checks (docs/chunks/sources).

### 12.3 Product Quality Evaluations

- Relevance score of generated items against source chunks.
- Diversity across post ideas.
- No unsupported claim rate.
- Time-to-first-event and total run latency.

---

## 14. Risks And Mitigations

- **Risk:** Cross-plan contamination in retrieval.
  - **Mitigation:** Mandatory `planId` filter and audit logging for retrieval queries.
- **Risk:** Streaming stalls and poor user trust.
  - **Mitigation:** Heartbeats + granular progress events + timeout watchdog.
- **Risk:** Excessive cost from large document sets.
  - **Mitigation:** document size caps, pre-filtering, tiered models, caching embeddings.
- **Risk:** Weak output consistency between agents.
  - **Mitigation:** strict schemas, repair node, critic gate before finalization.
- **Risk:** UI feels fake/opaque despite streaming.
  - **Mitigation:** strict agent timeline events, retrieval visibility, dual-stream UX.
- **Risk:** Throughput collapse under high concurrent workload.
  - **Mitigation:** queue-based worker architecture, concurrency limits, autoscaling, and backpressure.
- **Risk:** Hot-tenant noisy-neighbor effects.
  - **Mitigation:** per-workspace quotas, fair scheduling, and priority isolation.
- **Risk:** Vector retrieval latency degradation as corpus grows.
  - **Mitigation:** phased ANN rollout, partition strategy, cache layer, and p95 alerts.

---

## 15. Implementation Checklist (Team-Ready)

- [ ] Finalize plan-centric domain model and enums.
- [ ] Create Prisma migrations for content plan + knowledge + run artifacts.
- [ ] Implement SSE event schema package (shared backend/frontend types).
- [ ] Build ingestion tools (`parse_file`, `fetch_link_content`).
- [ ] Build chunk and embedding pipeline.
- [ ] Implement retriever with plan-first scope and citation output.
- [ ] Implement strategy/planner/critic/finalizer agents.
- [ ] Implement queue-backed background workers for ingestion/embedding/planning.
- [ ] Implement concurrency controls (global + per-workspace).
- [ ] Add SLO dashboards (TTF event, retrieval p95, run completion p95).
- [ ] Add autoscaling signals from queue depth + latency.
- [ ] Integrate streaming timeline in frontend content planning flow.
- [ ] Implement 3-layer streaming UI (header/timeline/details).
- [ ] Implement strict client event parser + schema guards.
- [ ] Implement retrieval evidence panel and citation preview.
- [ ] Implement dual-stream handling (agent events + output deltas).
- [ ] Implement agent reasoning summary events (`agent_reasoning_summary`).
- [ ] Add narrated timeline copy templates for each agent step.
- [ ] Add run viewer/debug panel for internal QA.
- [ ] Add test suite and quality evaluation harness.

---

## 16. Immediate Next Step

Start with **Phase 0 + Phase 1** in one sprint:

1. Lock schema and event contracts.
2. Create minimal content plan run streaming endpoint.
3. Connect frontend dialog to real stream (replacing placeholder generation).

This gives visible product progress quickly while enabling the full multi-agent RAG pipeline to be added incrementally.

---

## 17. Backend Implementation Phase Plan (Detailed)

This section is backend-only and execution-oriented. Each phase includes mini steps and expected end state.

### Phase B0 - Foundation Contracts And Data Model

**Goal:** Establish stable backend contracts before agent logic.

Mini steps:

1. Finalize backend enums:
   - `ContentPlanStatus`
   - `ContentPlanRunStatus`
   - `KnowledgeSourceType`
   - `AgentStepStatus`
2. Add Prisma models:
   - `ContentPlan`
   - `ContentPlanRun`
   - `PlanKnowledgeDocument`
   - `PlanKnowledgeChunk`
   - `ContentPlanItem`
   - optional `AgentStepLog`
3. Add indexes and constraints:
   - composite indexes for `workspaceId + planId`
   - retrieval indexes for `planId + documentId + chunkIndex`
   - foreign keys with cascade behavior aligned to workspace deletion rules
4. Add migration and generate Prisma client.
5. Add backend DTO/Zod schemas for:
   - create plan
   - create run
   - stream event payloads
6. Add repository/service skeleton files for new module (`contentPlanning`).

Expected at end of B0:

- Database schema supports plan-centric storage and run versioning.
- Backend compiles with typed contracts.
- No agent execution yet, but data foundations are production-safe.

### Phase B1 - Plan CRUD And Run Lifecycle APIs

**Goal:** Expose plan and run APIs with lifecycle state management.

Mini steps:

1. Implement routes:
   - `POST /content-plans`
   - `GET /content-plans`
   - `GET /content-plans/:planId`
   - `POST /content-plans/:planId/runs`
   - `GET /content-plans/:planId/runs/:runId`
2. Implement workspace authorization checks on every endpoint.
3. Add run lifecycle state transitions:
   - `PENDING -> RUNNING -> COMPLETED`
   - `PENDING/RUNNING -> FAILED`
4. Add basic run artifact persistence:
   - `intake`
   - `normalized` placeholder
   - `errorMessage`
5. Add idempotency support for run creation (header/key based).
6. Add controller-level error mapping and consistent API error shape.
7. Add run submission pattern:
   - API creates run record and enqueues background job
   - request returns quickly with run metadata/stream handle
8. Add priority and fairness controls in scheduler:
   - per-workspace active run cap
   - queue priority for interactive user-triggered runs

Expected at end of B1:

- Backend can create/list/get plans and runs.
- Runs are lifecycle-managed and auditable.
- Frontend can switch from mock IDs to real backend IDs.
- Run execution path is async-ready and safe for high concurrency.

### Phase B2 - SSE Event Streaming Infrastructure

**Goal:** Build strict, reliable streaming channel for timeline UX.

Mini steps:

1. Add stream endpoint:
   - `POST /content-plans/:planId/runs/stream`
2. Implement SSE setup utility:
   - headers
   - event write helper
   - heartbeat scheduler (1-3s)
3. Implement strict event serializer and validator:
   - `agent_step`
   - `agent_reasoning_summary`
   - `retrieval_result`
   - `agent_metric`
   - `final_answer_delta`
   - `done`
   - `error`
4. Persist major step outputs before `completed` events.
5. Add disconnect handling:
   - close stream safely
   - mark run failed or resumable depending on phase policy
6. Add synthetic stream mode (fake events) for UI integration testing.

Expected at end of B2:

- Frontend receives real-time, typed timeline events.
- Stream behavior is stable, debuggable, and resilient.
- UX team can fully build timeline UI before full agent logic exists.

### Phase B3 - Knowledge Ingestion Pipeline

**Goal:** Convert raw plan inputs into normalized plan knowledge documents.

Mini steps:

1. Implement note ingestion:
   - save note entries as `PlanKnowledgeDocument` rows.
2. Implement link ingestion:
   - fetch + sanitize + extract readable text.
3. Implement file ingestion:
   - map uploaded asset to document
   - parse by mime type (txt/pdf/docx first; OCR later)
4. Track extraction metadata:
   - content length
   - parser used
   - extraction confidence/failures
5. Emit stream events for each ingestion stage and counts.
6. Add retry policy for fetch/parse transient failures.

Expected at end of B3:

- Any plan input can be converted into normalized document records.
- Ingestion progress is visible in timeline.
- Failures are isolated and reported without crashing full run.

### Phase B4 - Chunking And Embedding Pipeline

**Goal:** Create retrieval-ready chunk index per plan.

Mini steps:

1. Implement OpenAI tokenizer-aware chunker with overlap policy.
2. Persist chunk rows with deterministic `chunkIndex`.
3. Integrate OpenAI embeddings and batch embedding jobs.
4. Store vector embeddings (pgvector column/index strategy).
5. Add re-chunk/re-embed policy for modified documents.
6. Emit chunk and embedding metrics:
   - documents processed
   - chunks created
   - embedding success/failure counts

Vector store implementation details in this phase:

7. Enable required PostgreSQL extensions in migration:
   - `vector` (pgvector)
   - `pg_trgm` (for optional hybrid lexical fallback)
8. Expand `plan_knowledge_chunks` schema with vector metadata:
   - `embedding` (`vector(N)`)
   - `embedding_model`
   - `embedding_dim`
   - `embedding_version`
9. Enforce vector integrity rules:
   - `embedding_dim` must match provider model dimension
   - keep chunk row even if embedding fails (`embedding = NULL`) for retryability
10. Create initial indexes:
   - B-tree `(plan_id, document_id, chunk_index)`
   - B-tree `(plan_id, created_at desc)`
   - B-tree `(workspace_id, plan_id)`
11. Choose vector query mode by scale:
   - low scale: exact vector search (no ANN index)
   - growth scale: ANN index (`ivfflat` or `hnsw`)
12. Implement embedding worker contract:
   - input: `chunk_id`, `text`, `plan_id`, `workspace_id`
   - process: normalize text -> batch embed -> atomic persist
   - output: `embedded_count`, `failed_count`, `failed_chunk_ids[]`
13. Implement retry strategy:
   - transient provider errors: exponential backoff (max 3)
   - permanent errors: mark failure reason and skip
14. Lock OpenAI model configuration:
   - default embedding model: `text-embedding-3-large` (quality-first)
   - fallback embedding model: `text-embedding-3-small` (cost/latency fallback)
   - persist model name and embedding dimension for every chunk row
15. Add chunking config constants (centrally versioned):
   - `chunk_target_tokens = 800`
   - `chunk_overlap_tokens = 100`
   - `chunking_strategy_version = v1_openai_token`

Expected at end of B4:

- Plan has searchable, vectorized chunk corpus.
- Retrieval prerequisites are complete.
- Timeline clearly communicates chunking/embedding stages.
- Vector storage contract is locked with model/version-aware metadata.
- Embedding pipeline is operational with retries and metrics.
- OpenAI chunking + embedding standards are locked for consistent retrieval behavior.

### Phase B5 - Retriever And Evidence Mapping

**Goal:** Implement plan-first retrieval and citation-ready evidence output.

Mini steps:

1. Implement query builder from normalized intake.
2. Run vector retrieval with mandatory `planId` filter.
3. Optionally merge explicitly attached shared workspace docs.
4. Rank results with hybrid scoring:
   - similarity
   - freshness
   - diversity penalty
5. Persist retrieval snapshot in run artifacts.
6. Emit transparency events:
   - documents found
   - chunks selected
   - top sources

Vector retrieval implementation details in this phase:

7. Standardize retriever query contract:
   - required: `query_embedding`, `plan_id`, `top_k`
   - optional: `include_shared_workspace_docs`
8. Enforce retrieval scope order:
   - primary: current `plan_id`
   - optional: explicitly attached shared docs only
9. Return structured evidence payload:
   - `chunkId`, `documentId`, `score`, `textPreview`, `sourceType`, `sourceLabel`
10. Add hybrid retrieval mode (phase-appropriate):
   - combine vector + lexical score
   - default weighting example: `0.75 * vector + 0.25 * lexical`
11. Add diversity de-duplication pass to reduce near-identical chunks.
12. Add active embedding version filter:
   - retriever must only use active `embedding_version` for plan/workspace.
13. Add retrieval cache for active runs:
   - cache key: `(runId, queryHash)`
14. Ensure query embeddings use the same OpenAI embedding family/version as indexed chunks (or compatible migration path).

Expected at end of B5:

- Backend retrieval is explainable and scoped correctly.
- Each run has evidence map ready for downstream agents.
- RAG trust signals are available to UI.
- Retrieval layer supports hybrid ranking and embedding-version-safe queries.
- Retrieval is aligned to OpenAI embedding compatibility rules.

### Phase B6 - Multi-Agent Planning Orchestration

**Goal:** Generate high-quality plan items using orchestrated agents.

Mini steps:

1. Implement strategy agent with strict output schema.
2. Implement planner agent to generate post items by target count.
3. Implement critic agent to remove duplicates/unsupported claims.
4. Implement finalizer agent to shape final response contract.
5. Add schema validation + repair loop per agent output.
6. Persist step artifacts and token/latency telemetry.
7. Emit per-agent action and reasoning summary events.

Expected at end of B6:

- End-to-end AI plan generation works on real knowledge.
- Outputs are structured, validated, and persisted.
- Users can watch every meaningful agent step in real time.

### Phase B7 - Hardening, Safety, And Operability

**Goal:** Prepare backend for production reliability and scale.

Mini steps:

1. Add guardrails:
   - max docs/chunks per run
   - model timeout caps
   - request size limits
2. Add quota and cost controls per workspace.
3. Add observability:
   - run/step tracing
   - stream latency metrics
   - failure dashboards
4. Add robust failure handling:
   - retry transient errors
   - fail-fast irrecoverable schema errors
5. Add integration and regression tests across all phases.
6. Add internal debug endpoint/view for run artifacts (admin only).

Vector hardening details in this phase:

7. Add re-embedding lifecycle:
   - triggers: model change, chunking policy change, source updates
   - process: background re-embed -> validate -> switch active version
8. Add vector observability:
   - embedding latency p50/p95
   - retrieval latency p50/p95
   - no-hit and low-confidence rates
   - failed embedding job rates
9. Add strict repository safety guards:
   - reject unscoped retrieval calls without `workspace_id` + `plan_id`
   - block direct/raw query paths that bypass scope filters
10. Add leakage prevention tests:
   - cross-plan isolation tests
   - cross-workspace isolation tests
11. Add operational guardrails:
   - max chunks per doc/run
   - max embedding tokens per run
   - ANN index rollout playbook based on corpus size
12. Add OpenAI model lifecycle policy:
   - controlled rollout when changing embedding model
   - background re-embed before active version switch
   - rollback plan to previous embedding version if retrieval quality drops
13. Add scale operations playbook:
   - queue depth alert thresholds
   - worker autoscaling rules
   - degraded-mode behavior (reduce topK/model tier under pressure)
14. Add noisy-neighbor protections:
   - per-workspace rate limits
   - per-workspace concurrent run limits
   - fair scheduler weights
15. Define and monitor production SLOs:
   - time-to-first-event
   - retrieval p95
   - stream disconnect/error rate
   - run success rate by workload tier

Expected at end of B7:

- Backend is production-ready for multi-agent plan generation.
- Failures are diagnosable, costs are bounded, and performance is measurable.
- Team has confidence to scale traffic and iterate on model quality.
- Vector store lifecycle (indexing, re-embedding, safety, monitoring) is production-hardened.
- OpenAI chunking/embedding model upgrades are managed safely with versioned cutovers.
- System is operationally prepared for million-user scale with controlled latency and throughput.

### Phase B8 - Post-Launch Enhancements (Optional)

**Goal:** Improve quality and product depth after stable launch.

Mini steps:

1. Add advanced chunking (semantic section boundaries).
2. Add source quality scoring memory over time.
3. Add background re-indexing workers.
4. Add multi-run learning analytics (what users accept/regenerate/edit).
5. Add model routing by task complexity.

Expected at end of B8:

- Better relevance, lower latency/cost, and improved plan acceptance rates.
- Backend supports continuous optimization without contract-breaking changes.

---

## 18. Vector Store Note

Vector store implementation details are intentionally integrated into the relevant backend phases:

- Phase `B4`: schema, embeddings, indexes, and vector-write pipeline
- Phase `B5`: retrieval query contract, hybrid ranking, and evidence payload
- Phase `B7`: re-embedding lifecycle, observability, safeguards, and isolation tests

This keeps execution guidance aligned directly with the implementation timeline.

