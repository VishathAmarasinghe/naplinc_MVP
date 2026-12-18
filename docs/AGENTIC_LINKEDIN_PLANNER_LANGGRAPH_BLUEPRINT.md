# Agentic LinkedIn Content Planner (LangGraph Blueprint)

## Purpose

Define a production-grade, agentic LangGraph architecture for a LinkedIn content planner that takes user intent (topic, number of posts, audience, goals, constraints), performs grounded research with RAG, reasons iteratively, and reliably outputs a high-quality content plan.

Hard requirement for this design:

- The planner LLM must never receive raw notes, full documents, or raw asset text directly in the initial planning payload.
- Planner receives only compact metadata/inventory and accesses knowledge through tools.

This document is design-only (no implementation code), aligned to LangGraph thinking patterns:

- Model workflow as discrete nodes.
- Keep state raw and explicit.
- Use tool calls for data/action steps.
- Add persistence, checkpointing, and resumability.
- Add guardrails to avoid non-productive loops.

---

## 1) Product Outcome

### Inputs

- Topic and theme boundaries.
- Requested post count.
- Target audience segments.
- Business goal (authority, leads, hiring, product awareness, etc.).
- Optional constraints (tone, formats, must-cover themes, forbidden themes, CTA constraints).
- Optional knowledge assets (notes, links, uploads).

### Outputs

- Structured plan artifact:
  - Content pillars.
  - Primary post lineup (sequence, angle, type, rationale, coverage points).
  - Citations/evidence references.
  - Quality notes and risk notes.
  - Optional alternates.

### Non-functional requirements

- Deterministic completion (no hanging loops).
- Evidence-grounded claims only.
- Bounded cost and token behavior.
- Full observability through stream events and traces.
- Recoverability through checkpoints and resumability.
- Context-window safety by design (chunked retrieval, bounded reads, no raw corpus injection).

---

## 2) Process to Automate (LangGraph Step 1)

The process is not “tool calling only.” It is a full reasoning lifecycle:

1. Normalize and lock user intent.
2. Ingest and index run-scoped knowledge into chunked/vectorized stores.
3. Build run-scoped inventory summary (counts + metadata only).
4. Run status-first knowledge checks (notes/doc/file stats) through tools.
5. Explore evidence progressively (stats-first, then targeted chunk/page/range reads).
6. Track coverage gaps and planning unknowns.
7. Draft post lineup and enforce quality gates.
8. Finalize artifact.
9. If planner fails to finalize, execute deterministic fallback finalization.

---

## 3) Proposed Graph Topology

```mermaid
flowchart TD
    startNode[Start] --> intakeNode[IntakeNormalizeNode]
    intakeNode --> inventoryNode[KnowledgeInventoryNode]
    inventoryNode --> plannerNode[PlannerReasonNode]

    plannerNode -->|"Tool call requested"| toolNode[ToolExecNode]
    toolNode --> guardNode[ProgressGuardNode]
    guardNode -->|"continue"| plannerNode

    plannerNode -->|"Valid final artifact emitted"| validateNode[ValidateFinalArtifactNode]
    guardNode -->|"stalled or no-progress threshold"| fallbackNode[FallbackFinalizeNode]
    fallbackNode --> validateNode

    validateNode -->|"valid"| persistNode[PersistResultNode]
    validateNode -->|"invalid"| repairNode[FinalRepairNode]
    repairNode -->|"repair success"| persistNode
    repairNode -->|"repair fail"| failNode[FailNode]

    persistNode --> endNode[End]
```



### Design intent

- One primary planner brain (`PlannerReasonNode`) drives decisions.
- Tool execution is explicit and audited.
- Guard node enforces convergence.
- Finalization has two paths:
  - Normal planner final artifact.
  - Deterministic fallback when planner stalls.

---

## 4) State Model (LangGraph Step 3)

State is the contract of the system. Keep it raw; do not store prompt-formatted text.

## 4.1 State Domains

### A) Run identity and execution control

- `workspaceId`
- `planId`
- `runId`
- `threadId`
- `checkpointNs`
- `durabilityMode`

### B) Intake domain

- `intake.topic`
- `intake.goal`
- `intake.audiences[]`
- `intake.requestedPostCount`
- `intake.constraints`
- `intake.knowledgeSignals` (counts and presence only, no raw content in planner payload)
- `intake.links[]`
- `intake.assetIds[]`

### C) Knowledge inventory domain

- `knowledge.sources[]` (run-scoped canonical list)
- `knowledge.sourceIndexByCanonicalKey`
- `knowledge.documents[]` (document metadata only)
- `knowledge.chunks[]` (references and metadata, not full text blobs)

### D) Planner cognition domain

- `planner.goalContract`
- `planner.workingMemory[]` (compact facts and decisions)
- `planner.openQuestions[]`
- `planner.hypotheses[]`
- `planner.coverageMap` (theme -> coverage status)
- `planner.evidenceCoverage[]` (evidence refs used)
- `planner.decisionHistory[]`
- `planner.confidence`

### E) Tooling and loop control domain

- `tool.lastTurnCalls[]`
- `tool.callHistory[]`
- `tool.signatureHistory` (executed signatures)
- `tool.blockHistory[]`
- `loop.sameToolStreak`
- `loop.consecutiveNoProgressTurns`
- `loop.turnCount`
- `loop.haltReason`

### F) Document reading progression domain

- `readProgress[documentId] = {`
  - `statsRead`
  - `recommendedReadMode`
  - `pagesListed`
  - `sectionsRead`
  - `rangesRead[]`
  - `fullRead`
  - `lastReadAt`
  - `}`

### G) Draft/final output domain

- `draft.contentPillars[]`
- `draft.primaryPosts[]`
- `draft.optionalPosts[]`
- `draft.qualityNotes[]`
- `final.artifact`
- `final.source = planner | fallback | repair`
- `final.validationReport`

### H) Observability domain

- `metrics.usefulToolCallRatio`
- `metrics.policyBlockCount`
- `metrics.duplicateBlockCount`
- `metrics.finalizeAttempts`
- `metrics.fallbackUsed`
- `events[]` (structured stream-ready events)

## 4.2 State principles

- Run-scoped knowledge is default.
- Canonical identity exists separately from DB row IDs.
- Large text payloads remain in storage/retrieval layer, not repeatedly in state.
- Memory is compact and explicitly updated each loop.
- Planner input is compact and metadata-first; all substantive reading happens via tools.

---

## 5) Tool System (LangGraph Step 2: Data + Action Steps)

Design tools by capability, not by current file boundaries.

## 5.1 Inventory and identity tools

- `listRunKnowledgeSources`
  - Returns run-scoped sources only.
- `canonicalizeSourceIdentity`
  - Produces canonical source key for dedupe across re-ingestions.
- `getSourceByCanonicalKey`

## 5.2 Retrieval tools (RAG)

- `getKnowledgeInventoryStatus`
  - Returns source counts and per-source stats (chars/words/pages/chunks) without raw text.
- `searchKnowledgeChunks`
  - Semantic retrieval by query + optional source filters.
- `getChunkNeighborhood`
  - Adjacent context for a chunk.
- `getDocumentStats`
  - Size, page/chunk profile, recommended read mode.
- `listDocumentPages`
- `readDocumentSections`
- `readDocumentRange`
- `readDocumentFull`
  - Allowed only under explicit policy conditions.

## 5.3 Planning support tools

- `findCoverageGaps`
- `clusterEvidenceByTheme`
- `extractStructuredFacts`
- `scorePlanQuality`
- `enforceUniqueness`
- `enforceCitationCoverage`

## 5.4 Finalization tools

- `validateFinalArtifact`
  - Schema + policy checks.
- `finalizePlanFallback`
  - Deterministic artifact builder from current state and evidence.
- `repairFinalArtifact`
  - Controlled normalization/repair pass.

## 5.5 Tool policies

- Per-turn same-tool cap.
- Per-turn max distinct documents for read/stats tools.
- Stats-first read policy.
- Productive retry only after state change/precondition change.
- Duplicate signature protection for executed calls.
- Zero raw corpus injection policy for planner payload.
- Reads should be chunk/page/range-first; full reads are exceptional.

---

## 6) Agentic Behavior Contract

To be truly agentic, planner must:

- Use goals to choose next smallest useful action.
- Maintain internal memory that affects next decisions.
- Prefer cheap actions before expensive reads.
- Explicitly reduce unknowns each turn.
- Stop tool calling when finalization criteria are met.

Failure mode to avoid:

- “Tool-only loops” with no memory update and no convergence.

---

## 7) RAG Strategy

## 7.1 Ingestion

- Ingest notes/links/files as run-scoped sources.
- Generate canonical source identity metadata.
- Chunk and embed with quality metadata.
- Persist source-level stats for status-first planning (char/word/page/chunk counts).

## 7.2 Retrieval hierarchy

1. `getKnowledgeInventoryStatus`
2. `getDocumentStats`
3. `searchKnowledgeChunks`
4. `getChunkNeighborhood`
5. `listDocumentPages` or `readDocumentSections`
6. `readDocumentRange`
7. `readDocumentFull` only when policy allows

## 7.3 Anti-duplication in retrieval

- Retrieve by canonical source key where possible.
- Collapse equivalent source variants before planner payload assembly.
- Limit planner-facing document refs to high-value, non-redundant set.

---

## 8) Memory and Persistence Model

Based on LangGraph persistence + memory guidance:

### Short-term memory

- Keep thread-scoped state in checkpointer-backed thread.
- Use deterministic `threadId = workspaceId:planId:runId`.

### Checkpoints

- Save at super-step boundaries.
- Use checkpoint history for replay and debugging.

### Memory compaction

- Trim/summarize message history while preserving tool-call pairing integrity.
- Keep long-lived planner cognition in structured state fields, not only chat messages.

### Durable execution expectations

- Resume from checkpoint after failures.
- Avoid repeating side effects by deterministic node/task boundaries.

---

## 9) Streaming and UX Events

Stream with multiple modes:

- `updates` for state deltas.
- `tools` for tool lifecycle.
- `messages` for model token streaming where needed.
- `custom` for domain events.

Recommended custom events:

- `planner_turn_started`
- `planner_memory_updated`
- `coverage_gap_identified`
- `read_policy_blocked`
- `fallback_finalize_started`
- `final_artifact_validated`
- `run_completed`

This keeps frontend behavior explainable and debuggable.

---

## 10) Human-in-the-loop and Interruptions

Use interrupts only where business-critical:

- High-risk finalization when confidence is low and claims are sensitive.
- Manual approval for publishing pipeline handoff.
- Optional review when fallback finalization used.

Interrupt payloads must be concise and actionable.
Resumption always uses same `threadId`.

---

## 11) Quality Gates and Completion Rules

A run is complete only when:

- Final artifact is schema-valid.
- Required post count satisfied (or explicit shortfall reason captured).
- Citation coverage threshold passes.
- Duplicate and overlap checks pass.
- Policy blocks are not unresolved.

If not complete:

- Attempt repair.
- If still invalid, fail with diagnostic payload (never silent success).

---

## 12) Guardrails Against Known Failures

Address observed failure classes directly:

- Cross-run source duplication in planner input.
- Same-turn tool fanout explosions.
- Stats/read dead-end loops.
- Duplicate-call churn without progress.
- Missing final artifact after long loop.

Required safeguards:

- Run-scoped retrieval by default.
- Canonical source dedupe before planner payload.
- Progress-based halting conditions.
- Deterministic fallback finalization path.

---

## 13) Operational Metrics

Track per run:

- `toolCallsTotal`
- `policyBlocksTotal`
- `usefulToolCallRatio`
- `avgDistinctDocsPerTurn`
- `noProgressTurnCount`
- `fallbackFinalizeUsed` (0/1)
- `finalArtifactValidity` (0/1)
- `citationCoverageRate`
- `duplicatePostRate`
- `timeToCompletionMs`

Alert candidates:

- fallback rate above threshold
- invalid final artifact > 0
- high policy block ratio
- repeated no-progress loops

---

## 14) Test Strategy (Design-Level)

### Scenario classes

- Small clean input (notes only).
- Mixed notes + links + files.
- Duplicate source across multiple prior runs.
- Large document requiring progressive read.
- Sparse evidence requiring retrieval expansion.

### Behavioral assertions

- Planner converges within loop budget.
- No invalid tool-result sequencing.
- Memory fields evolve with each meaningful turn.
- Final artifact always produced via planner or fallback.

---

## 15) Minimal Viable Graph (Phase 1)

Phase 1 should prioritize stability:

- Keep one planner + tool executor + guard + validate + fallback path.
- Enforce strict run-scoped source handling.
- Ensure deterministic completion.

Then expand:

- richer interrupts,
- advanced memory summarization,
- subgraph modularization (retrieval subgraph, quality subgraph, finalization subgraph).

---

## 16) Recommended Subgraph Decomposition (Phase 2)

```mermaid
flowchart TD
    parentGraph[PlannerParentGraph] --> retrievalSubgraph[RetrievalSubgraph]
    parentGraph --> qualitySubgraph[QualitySubgraph]
    parentGraph --> finalizeSubgraph[FinalizeSubgraph]
```



### Suggested boundaries

- Retrieval subgraph: source selection, stats/read progression, evidence assembly.
- Quality subgraph: uniqueness, citation, quality scoring, repair suggestions.
- Finalize subgraph: final artifact build, validation, fallback.

This allows independent iteration while preserving contract interfaces.

---

## 17) Final Design Principles

- Agentic means goal-directed convergence, not frequent tool calls.
- Memory must influence decisions, not just exist in logs.
- Source identity must be canonicalized to avoid false diversity.
- Every run must end deterministically with valid artifact or explicit diagnostic failure.
- Observability is a first-class design feature, not an afterthought.
- Planner should think with compact state and fetch knowledge on-demand, never by bulk prompt injection.

---

## 18) Real End-to-End Scenarios (with Dummy Data)

Below are three realistic scenarios showing how the agent behaves from intake to completion.

### Shared user intake payload (baseline)

```json
{
  "intake": {
    "topic": "AI workflow automation for B2B SaaS founders",
    "goal": "Build authority and generate leads",
    "postCount": 7,
    "audiences": ["Founders", "Marketing Leads"],
    "audienceNotes": "Keep tone practical and tactical",
    "knowledgeBase": {
      "notes": [
        "Our ICP is 10-100 employee B2B SaaS companies",
        "Main pain is fragmented GTM execution"
      ],
      "links": [
        "https://example.com/industry-report"
      ],
      "assetIds": [
        "5b21e90c-745a-4428-a8fe-6510bc02d600"
      ]
    }
  }
}
```

### Scenario 1: Clean run (normal planner finalization path)

#### What happens

1. `IntakeNormalizeNode` validates fields and sets `goalContract`.
2. `KnowledgeInventoryNode` ingests:
  - 2 notes (chunked and indexed),
  - 1 link (successfully extracted),
  - 1 file (parsed into text and chunks).
3. Planner starts with compact inventory metadata only (`knowledgeSignals` + `documentRefs`).
4. Planner calls:
  - `getKnowledgeInventoryStatus` first,
  - `listRunKnowledgeSources`,
  - `searchKnowledgeChunks` for missing themes,
  - `getDocumentStats` for top 2 documents,
  - `readDocumentSections`/`readDocumentRange` on one long source.
5. Planner updates memory:
  - `openQuestions` shrinks from 4 to 1.
  - `coverageMap` marks 6/7 target themes as covered.
6. Planner runs quality tools:
  - `enforceUniqueness`,
  - `enforceCitationCoverage`,
  - `scorePlanQuality`.
7. Planner emits valid final artifact JSON.
8. `ValidateFinalArtifactNode` passes, `PersistResultNode` writes final output, stream ends with `done`.

#### Example final outcome

- 7 primary posts generated.
- 3 content pillars.
- Citation coverage 100%.
- Fallback not used.

---

### Scenario 2: Duplicate historical source IDs (agent still converges)

#### Input condition

Same file was uploaded in previous runs, so DB has many rows with different `documentId` values but same source URL/content.

#### What happens

1. Retrieval initially sees many chunk hits from old and current rows.
2. `KnowledgeInventoryNode` canonicalizes source identity and collapses duplicates before planner payload assembly.
3. Planner receives only canonicalized `documentRefs` (for example 3 refs instead of 15 IDs).
4. Planner calls `getDocumentStats` for each canonical source (bounded fanout).
5. Read policy enforces progressive access; no repeated same-turn stats storm.
6. Planner identifies gaps with `findCoverageGaps` and fills them via `searchKnowledgeChunks`.
7. Planner finalizes normally with valid JSON.

#### Example final outcome

- Tool-call count reduced from high fanout pattern to bounded sequence.
- Policy block count remains low.
- No loop stall, no fallback finalize.

---

### Scenario 3: Planner stalls in low-progress loop (deterministic fallback path)

#### Input condition

Knowledge is sparse/inconsistent (for example link extraction partially fails and uploaded asset text is noisy).

#### What happens

1. Planner attempts retrieval and document reads but repeatedly hits low-value outcomes.
2. `ProgressGuardNode` detects:
  - consecutive no-progress turns,
  - repeated blocked signatures,
  - unresolved finalization after loop budget threshold.
3. Guard triggers `finalizePlanFallback`.
4. Fallback tool deterministically builds artifact from:
  - highest-confidence evidence chunks,
  - known user constraints (`postCount=7`, audiences, tone),
  - quality gate minimums (uniqueness + citation coverage).
5. `ValidateFinalArtifactNode` checks schema and policy.
6. If valid, persist output and mark `final.source = "fallback"`.
7. Stream emits completion with explicit fallback metadata.

#### Example final outcome

- Run still completes with 7 planned posts.
- Quality notes include confidence caveats for weak themes.
- Operators can monitor `fallbackFinalizeUsed=1` and inspect traces for tuning.

---

### Why these scenarios matter

- Scenario 1 proves ideal agentic behavior.
- Scenario 2 proves dedupe and anti-fanout correctness.
- Scenario 3 proves deterministic completion under degraded conditions.

---

## 19) Planner Input Contract (Strict)

Planner receives only:

- topic, goal, requested post count, audience constraints,
- inventory counts (for example: `notes=(we can give where those stored etc, or id so tools can call and get things. and tools need to be capable of reteriving things`, `documents=we can give where those stored etc, or id so tools can call and get things. and tools need to be capable of reteriving things`, `links=1`, `assets=we can give where those stored etc, or id so tools can call and get things. and tools need to be capable of reteriving things`),
- compact source references (`documentId`, type, label, stats hint),
- allowed tool list and policy hints.

Planner does not receive:

- raw note text,
- full document text,
- full extracted link/article content,
- full chunk corpus.

Knowledge access path is always tool-mediated and progressive.

---

## 20) Implementation Gap Matrix (Current vs Target)

Use this table to track what is already done and what still needs implementation to match this blueprint.


| Area                               | Target Behavior                                                                     | Current Status      | Gap Summary                                                                                                              | Priority |
| ---------------------------------- | ----------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------- |
| Planner payload hygiene            | Only compact intake + inventory metadata in planner input; no raw corpus injection  | **Partial**         | Raw corpus is mostly avoided, but contract is not yet strictly enforced across all ingestion/retrieval paths             | High     |
| Notes/docs direct injection policy | Never inject raw notes/docs/files directly into planner prompt                      | **Partial**         | Runtime intent exists, but enforcement needs explicit guards and tests                                                   | High     |
| Run-scoped retrieval consistency   | Inventory and retrieval must use same run scope by default                          | **Wrong**           | Inventory tools are run-scoped, but retrieval path can include historical plan data, causing duplicate document variants | Critical |
| Source canonicalization            | Same source across re-ingestions should collapse to one canonical identity          | **Not implemented** | Current dedupe still relies heavily on `documentId`, allowing same content with different IDs                            | Critical |
| Status-first reading               | Planner first checks source stats/counts, then reads progressively                  | **Partial**         | Stats-first guard exists for reads, but planner can still fan out too broadly in one turn                                | High     |
| Progressive read strategy          | Chunk/page/range-first reads; full reads only when justified                        | **Partial**         | Guardrails exist, but repeated broad reads still happen in bad trajectories                                              | High     |
| Tool fanout control                | Bounded same-tool and per-turn document fanout                                      | **Partial**         | Same-tool cap exists, but model can still request too many similar calls and waste turns                                 | High     |
| Duplicate retry behavior           | Block true duplicates, allow productive retries after state change                  | **Partial**         | Duplicate block can still create dead-end cycles in low-progress runs                                                    | High     |
| Reasoning memory usage             | `workingMemory/openQuestions/coverage` must evolve and influence next planner turns | **Wrong**           | Memory is tracked server-side but not strongly re-injected as structured context each turn                               | Critical |
| Coverage-driven convergence        | Planner should reduce unknowns each turn and converge                               | **Partial**         | Convergence works in good runs, but loop churn appears in difficult runs                                                 | High     |
| Deterministic completion           | Always end with valid artifact via planner or fallback                              | **Wrong**           | Failure mode still occurs: final artifact missing after loop churn                                                       | Critical |
| Fallback finalization tool         | Deterministic finalize path when planner cannot emit valid JSON                     | **Not implemented** | No guaranteed fallback completion path in current flow                                                                   | Critical |
| Final artifact validation & repair | Validate schema/policy and repair before fail                                       | **Partial**         | Validation exists, repair/fallback chain is incomplete                                                                   | High     |
| SSE reliability                    | Stream must stay alive and clearly indicate progress/outcomes                       | **Implemented**     | SSE transport is healthy; failures are logic-level, not stream-level                                                     | Medium   |
| Tool-call message integrity        | Every tool call must have matching tool result message                              | **Implemented**     | Pairing appears correct in observed traces                                                                               | Medium   |
| Observability richness             | Metrics for no-progress loops, fallback rate, useful tool ratio                     | **Partial**         | Core events exist, but blueprint-level KPIs are incomplete                                                               | Medium   |
| Durable execution usage            | Checkpointer + thread semantics used consistently                                   | **Partial**         | Thread/checkpoint behavior exists but production-grade durability modes and replay workflows need hardening              | Medium   |
| HITL interruption points           | Optional human approval/review for low-confidence or risky outputs                  | **Not implemented** | No explicit interruption strategy in planner lifecycle yet                                                               | Low      |
| Subgraph modularization            | Retrieval/quality/finalization as separable subgraphs                               | **Not implemented** | Monolithic runtime path currently; modular decomposition pending                                                         | Low      |


### Reading the table

- **Implemented**: behavior is present and aligns with blueprint intent.
- **Partial**: behavior exists but does not reliably satisfy target in all runs.
- **Wrong**: current behavior conflicts with target and causes observed failures.
- **Not implemented**: blueprint capability not yet built.

### Minimum set to achieve target behavior quickly

1. Fix run-scope mismatch in retrieval.
2. Add canonical source dedupe beyond `documentId`.
3. Add deterministic fallback finalization tool path.
4. Make reasoning memory explicitly feed planner decisions each turn.
5. Tighten fanout + productive retry logic to prevent dead-end loops.

