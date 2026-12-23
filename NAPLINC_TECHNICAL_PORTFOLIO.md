# Naplinc — Technical Portfolio Showcase

**Role alignment:** AI Engineer · Applied AI Engineer · GenAI Engineer · Senior Software Engineer (AI) · Full-Stack AI Engineer

**One-line positioning**

> Built **Naplinc**, a multi-tenant LinkedIn creator SaaS with **LangChain / LangGraph multi-agent systems**, **document RAG**, **SSE-streamed tool agents**, **BullMQ workers**, a **Python Docling ML sidecar**, and a separate **AI infographic compile pipeline** (strategy → layout → spatial validation).

---

## 1. Product overview

**Naplinc** is a personalized AI growth partner for LinkedIn creators: founders, freelancers, ghostwriters, and small teams. It helps users create authentic LinkedIn content (text posts, carousels, infographics), plan multi-post campaigns grounded in their own documents and notes, and collaborate inside workspaces with roles and LinkedIn account connections.

The product sits in the mid-market between Taplio-style AI automation and AuthoredUp-style writing UX, with a focus on **personalization**, **document-grounded generation**, and **safe, guided workflows** rather than risky engagement automation.

### What ships in the codebase today

| Capability | What it does |
|------------|--------------|
| **Agentic content planning** | Multi-agent LangGraph pipeline: document intelligence → strategy → content plan generation, with tool-first RAG |
| **Nappy plan-edit chat** | Streaming tool agent that retrieves plan knowledge, proposes patches, and edits plans conversationally |
| **Post generation** | Template-driven multi-agent pipeline (brief → writer → quality review / remediation) over SSE |
| **AI ghostwriter** | Guided multi-step ghostwriting sessions |
| **Ideation chat** | Conversational ideation that leads into post generation |
| **Content repurpose** | Generate posts from PDFs/DOCX/PPTX/web via Docling + chunk RAG + chat agents |
| **Workspaces & auth** | Multi-tenant workspaces, roles, invites, Google/LinkedIn OAuth, LinkedIn connect for posting scopes |
| **Brand kits & uploads** | Workspace assets and brand kits for grounded generation |
| **AI Infographics Studio** | Separate product: multi-agent layout compiler (strategy → design → layout → spatial patches → validator) |
| **Carousel Maker** | Separate app for carousel design data (palettes, fonts, templates) |

---

## 2. Skills this project demonstrates (recruiter map)

Use this section to map Naplinc work to common AI job reqs.

| Hiring keyword | Evidence in Naplinc |
|----------------|---------------------|
| **Multi-agent systems** | LangGraph orchestrators for content planning and infographics; ReAct-style agents with explicit phase routing |
| **RAG / retrieval** | Chunking, embeddings (`text-embedding-3-large`), inventory → retrieve → deep-read tool pattern; no dumping raw corpora into planner context |
| **LangChain / LangGraph** | Production use of `@langchain/langgraph`, `createAgent`, tools, Zod-structured outputs |
| **Prompt engineering** | Versioned prompts, hardening guides, regression suites, prompt/tool/retrieval audit tables |
| **LLM observability** | LangSmith tracing; agent step logs; tool-call and prompt audits in Postgres |
| **Streaming GenAI UX** | Server-Sent Events for planning, generation, ideation, repurpose, and plan-edit chat; Vercel AI SDK on the frontend |
| **Document AI / OCR-adjacent** | IBM Docling (layout-aware PDF/DOCX/PPTX) as a Python FastAPI microservice; lite parsers + Playwright / Jina Reader fallbacks |
| **Structured generation** | Zod-validated LLM outputs (quality scores, plans, patches); deterministic validators in the infographic pipeline |
| **Eval / quality loops** | Quality review agent + remediation; plan-edit eval runner; Agent2 unit + OpenAI integration specs |
| **Async AI jobs** | BullMQ + Redis for heavy document analyze jobs; capacity limits and stale-run recovery |
| **Full-stack product ownership** | Next.js 16 + React 19 UI, Express modular monolith, Prisma/Postgres, OAuth, multi-tenancy |
| **Systems design** | Modular monolith + specialized services (Docling, icons, infographics, carousel) |
| **TypeScript + Python** | Node orchestration + Python ML extraction sidecar |

---

## 3. System architecture

### High-level topology

```
┌─────────────────────┐     JWT cookie      ┌──────────────────────────────────┐
│  Next.js frontend   │ ──────────────────► │  Express modular monolith (TS)   │
│  (App Router, :3000)│                     │  REST + SSE  (:5500)             │
└─────────────────────┘                     └───────────────┬──────────────────┘
                                                            │
                    ┌───────────────────────────────────────┼────────────────────────┐
                    ▼                                       ▼                        ▼
            ┌──────────────┐                      ┌─────────────────┐      ┌────────────────────┐
            │ PostgreSQL 16│                      │ Redis 7 + BullMQ│      │ Docling worker     │
            │ Prisma ORM   │                      │ analyze queue   │      │ FastAPI + Docling  │
            │ embeddings   │                      │ Bull Board :3100│      │ Python (:8080)     │
            │ as JSON +    │                      └─────────────────┘      └────────────────────┘
            │ app cosine   │
            └──────────────┘

Adjacent products:
  Infographics Next (:3001)  →  Infographics Express (:4100) + Postgres
  Carousel Next              →  Carousel Express (:5510) + Postgres
  Iconify icons server       →  icon assets for visual products
```

### Architectural pattern

- **Modular monolith** for the core product (`backend/`): domain folders, shared Prisma schema, workspace-scoped APIs.
- **Specialized microservices** where ML or product boundaries demand it (Docling worker, Infographics stack, Carousel stack, Iconify).
- **SSE (not WebSockets)** for long-running agent runs: progress events, reasoning vs final answer channels, tool lifecycle.
- **Multi-tenancy** via workspaces and roles (`OWNER`, `ADMIN`, `CLIENT`, `TEAM_MEMBER`, `CONTENT_MANAGER`).
- **Hybrid document pipeline**: heavy layout-aware extraction in Python; orchestration, RAG, and agents in Node/TypeScript.

### Auth & security surface

- Email/password + **Google OAuth** + **LinkedIn OAuth** (sign-in)
- Separate LinkedIn **workspace connect** for posting-related scopes
- JWT in HTTP-only cookie; Next.js middleware gate
- Helmet, CORS allowlist, bcrypt password hashing
- Internal service auth for Docling (`X-Internal-Token`)

---

## 4. GenAI / Applied AI deep dive

This is the core of the portfolio story for AI-focused roles.

### 4.1 Content Planning Agent2 (multi-agent RAG)

**Goal:** Turn user documents and notes into a grounded LinkedIn content plan without stuffing the full corpus into the model context.

**Pipeline shape**

1. **Document Intelligence** – normalize sources, load documents, extract structure, semantic chunk, score, embed, summarize, synthesize document models  
2. **Strategy Planner** – ReAct-style agent that uses knowledge tools (inventory / retrieve / deep-read) to decide themes and formats  
3. **Content Generator** – produces plan items grounded in retrieved knowledge  

**Tool inventory (13 tools)**

| Tool | Role |
|------|------|
| `sourceNormalize` | Canonicalize uploaded / pasted sources |
| `documentLoader` | Load workspace uploads into the plan |
| `structureExtractor` | Extract document structure |
| `semanticChunker` | Chunk for retrieval |
| `chunkScorer` | Relevance scoring (heuristic and/or embedding-based) |
| `chunkEmbeddingWriter` | Persist OpenAI embeddings |
| `chunkSummarizer` | Per-chunk summaries |
| `sectionAggregator` | Section-level aggregation |
| `globalSynthesizer` | Document-level synthesis |
| `knowledgeRetriever` | Vector / metadata retrieval |
| `documentOverview` | Compact document inventory for agents |
| `deepReader` | Targeted deep read of selected chunks |
| `formatDecision` | LinkedIn format decisions |

**Key design choice (tool-first RAG):** planners do not receive raw documents by default. They call tools to inventory knowledge, retrieve relevant chunks, then deep-read only what they need. That is production-minded context-window and cost control.

**Frameworks:** LangChain `createAgent`, LangGraph `StateGraph`, ChatOpenAI, Zod contracts, LangSmith.

### 4.2 Nappy plan-edit chat (streaming tool agent)

Conversational editing of an existing content plan:

- Retrieve plan knowledge and reindex when needed  
- Propose structured patches (not free-form rewrite-only)  
- Stream **reasoning** vs **final answer** channels for a Cursor-like agent UX  
- Eval runner for regression-style checks  

Architecture docs cover prompt baselines, changelogs, rollout runbooks, and streaming tool lifecycle.

### 4.3 Post generation + quality loop

Multi-agent text post pipeline:

- **Brief agent** → structured brief from user intent / templates  
- **Writer agent** → LinkedIn-ready draft using guidelines and templates  
- **Quality review agent** → Zod-scored editorial metrics  
- **Remediation** → fix drafts that fail quality thresholds  

Template methods include from-scratch, from-conversation, tips-topic, book-learnings, recent-learning, recent-struggle, tool-love, and AI ghostwriter entry points.

### 4.4 Content repurpose (Generate From Documents)

End-to-end document → LinkedIn content flow:

1. Upload / URL ingest  
2. **BullMQ** analyze job  
3. **Docling** convert + chunk (or lite Node parsers / Playwright / Jina Reader)  
4. Embedding + RAG chat agent over session understanding  
5. Generation agent grounded in retrieved sections  

This demonstrates **polyglot AI systems design**: Python for document ML, Node for product orchestration and agents.

### 4.5 Infographics multi-agent compile pipeline (agentsV2)

Separate GenAI product for visual LinkedIn assets:

| Phase | Responsibility |
|-------|----------------|
| Strategy Agent | Semantic intent and content strategy |
| Design / Layout Planner | Layout plan from strategy |
| Section Compiler + Patch Engine | Spatial patches into a layout document |
| Validator Engine | Deterministic validation (errors, warnings, fix suggestions) with retry / auto-recover |

This is a **LLM + compiler hybrid**: generative agents propose structure; deterministic validators enforce layout correctness. That pattern is highly relevant to Applied AI / GenAI engineering interviews.

### 4.6 Models & providers (config defaults)

| Concern | Typical choice |
|---------|----------------|
| Chat (small) | `gpt-4o-mini` |
| Chat (large) | `gpt-4.1` (and gpt-5-family options in infographics) |
| Embeddings | `text-embedding-3-large` |
| Provider | OpenAI (`LLM_PROVIDER=openai`) |
| Tracing | LangSmith (`naplinc-infographics` and content-planning traces) |

### 4.7 Vector / RAG storage note

Embeddings are stored as **JSON arrays in PostgreSQL** (`plan_knowledge_chunks`, content-repurpose chunks) with **application-level cosine similarity** and embedding versioning / reindex tools.

This is a deliberate early-stage RAG store (fast to ship, fully inspectable). A natural next step for scale is pgvector or a dedicated ANN index (Pinecone / Qdrant / Weaviate). Being able to explain *why* JSON + cosine was chosen, and *when* to migrate, is a strong interview talking point.

### 4.8 AI reliability & ops primitives

- SSE progress + run capacity limits  
- Stale-run / stale-job recovery  
- Queue pressure thresholds (degrade / reject)  
- Audit tables: `tool_call_audits`, `prompt_audits`, `retrieval_audits`, `agent_step_logs`, `run_decision_logs`  
- Agent2 unit specs + OpenAI integration specs per tool  
- Prompt hardening guides and eval dataset stubs  

---

## 5. Full technology stack

### Core product

| Layer | Technologies |
|-------|----------------|
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, MUI 7, shadcn/Radix, Redux Toolkit, Vercel AI SDK (`ai`), axios, Motion |
| **Backend** | Node.js, Express 4, TypeScript 5.3, Zod, Helmet, Passport (Google + LinkedIn OAuth2), JWT, bcrypt, Multer |
| **Data** | PostgreSQL 16, Prisma 6, Redis 7 |
| **Jobs** | BullMQ, ioredis, Bull Board |
| **LLM** | OpenAI Node SDK, LangChain, LangGraph, `@langchain/openai`, LangSmith |
| **Docs (Node)** | pdf.js-extract, word-extractor |
| **Mail (dev)** | Nodemailer + Mailpit |

### Document intelligence service

| Layer | Technologies |
|-------|----------------|
| API | FastAPI, Uvicorn |
| Core | **Docling** (IBM / DS4SD layout-aware conversion) |
| Lite parsers | pypdf, python-docx, python-pptx, striprtf, mistune |
| Web | httpx, Playwright, optional Jina Reader |

### Infographics product

| Layer | Technologies |
|-------|----------------|
| Frontend | Next.js 16, React 19, Tailwind 4, shadcn, Zustand, Vercel AI SDK |
| Backend | Express, Prisma, LangChain / LangGraph, SSE compile pipeline |
| Icons | Iconify API server (Docker) |

### Carousel product

| Layer | Technologies |
|-------|----------------|
| Frontend | Next.js |
| Backend | Express 5, Prisma, Zod (design data APIs) |

### Local infrastructure

Docker Compose: Postgres, Redis, pgAdmin, Bull Board, Mailpit, Docling worker (memory-limited for layout ML).

### R&D / adjacent exploration (shows depth)

- Excalidraw canvas integration research for visual LinkedIn templates  
- HTML → scene-graph / design-document experiments for canvas compilation  
- Large architecture / prompt / agent design corpus under `docs/`  

---

## 6. Domain modules (backend)

| Module | Responsibility |
|--------|----------------|
| `auth` | Register, login, logout, OAuth, password reset |
| `users` | User profile / CRUD |
| `workspaces` | Tenancy, members, invites; mounts feature routes |
| `connectedAccounts` | LinkedIn connections |
| `contentPlanning` | Agent2 graph, RAG knowledge, plan runs, Nappy chat |
| `contentRepurpose` | Docling client, analyze queue, RAG chat + generate |
| `postGeneration` | Brief / writer / quality review pipelines |
| `ghostwriter` | Multi-step ghostwriter agents |
| `ideationChat` | Ideation conversation memory → posts |
| `canvasProjects` / `canvasTemplates` | Canvas project surfaces |
| `workspaceBrandKits` / `workspaceUploads` | Brand and file assets |

---

## 7. Engineering practices that stand out

1. **Product-shaped AI**, not notebook demos: workspaces, OAuth, roles, uploads, and SSE UX around every major agent.  
2. **Contracts first**: Zod schemas for LLM outputs and tool I/O; documented tool specs.  
3. **Testable agent tools**: each Document Intelligence tool has executors and integration specs runnable without the full UI.  
4. **Observability as data**: prompt, tool, and retrieval audits persisted alongside agent step logs.  
5. **Separation of concerns**: Python for document ML; TypeScript for orchestration and product APIs.  
6. **Hybrid compilers**: infographics validators prove comfort with deterministic guardrails around generative systems.  
7. **Operational thinking**: queues, stale recovery, capacity limits, internal service tokens.  

---

## 8. Resume / LinkedIn bullet bank

Copy and adapt these bullets; keep them truthful to what you personally built.

- Designed and implemented a **LangGraph multi-agent content planning system** with a 13-tool Document Intelligence pipeline (chunk → embed → retrieve → deep-read) so planners stay tool-first and context-efficient.  
- Built **RAG over user documents** using OpenAI `text-embedding-3-large`, Postgres-backed chunk stores, embedding versioning, and application-level similarity search.  
- Shipped **SSE-streamed GenAI UX** for planning, post generation, ideation, and plan-edit chat, including reasoning vs answer channels and tool lifecycle events.  
- Implemented a **LinkedIn post quality loop** with Zod-structured scoring and an automated remediation agent.  
- Architected a **polyglot document pipeline**: FastAPI + Docling (Python) for layout-aware extraction, BullMQ workers for analyze jobs, Node agents for RAG chat and generation.  
- Built an **infographic compile pipeline** (strategy → layout plan → spatial patches → deterministic validator) combining LLMs with compiler-style validation.  
- Delivered a **multi-tenant SaaS backend** (Express modular monolith, Prisma/Postgres, JWT + Google/LinkedIn OAuth, workspace roles) around production AI features.  
- Instrumented agents with **LangSmith tracing** and Postgres audit tables for prompts, tool calls, and retrievals to support iteration and debugging.  

---

## 9. Interview talking points (STAR-ready)

### “How do you design a multi-agent system?”

Walk through Agent2: phases, state, routing, retry caps, and why Document Intelligence is a tool pipeline agents call rather than a single mega-prompt. Mention LangGraph state annotations and SSE run observability.

### “How do you do RAG in production?”

Explain inventory → retrieve → deep-read; chunk summaries and document models; embedding versioning; why you avoided dumping full PDFs into the planner; tradeoffs of JSON embeddings vs pgvector/ANN.

### “How do you keep LLM outputs reliable?”

Zod schemas, quality review + remediation, prompt hardening / regression docs, deterministic validators in the infographic path, and audit logs for failed tool calls.

### “How do you handle long-running AI jobs?”

SSE for user-visible progress; BullMQ for heavy Docling analyze work; stale-run recovery; queue pressure thresholds.

### “What’s hard about document AI?”

Layout-aware extraction (Docling) vs lite parsers; OCR flags; web fetch fallbacks (Playwright / Jina); chunking quality for LinkedIn format decisions.

### “Show me systems thinking beyond prompts.”

Multi-tenant workspaces, OAuth boundaries, internal service tokens, modular monolith vs sidecar services, and separating generative planning from deterministic layout validation.

---

## 10. Suggested portfolio narrative (60-second pitch)

> Naplinc is a LinkedIn creator SaaS I built end-to-end. The AI core is not a single chatbot: it is a set of multi-agent systems. Content planning uses LangGraph with a Document Intelligence pipeline of thirteen tools that chunk, embed, and retrieve so the planner never needs the raw corpus in context. Posts go through brief, writer, and quality-review agents with structured scoring. Document repurposing runs Docling in a Python FastAPI worker behind BullMQ, then RAG agents in Node. Separately, I built an infographic pipeline that treats layout like a compiler: agents propose structure, a validator enforces geometry. The product layer is a TypeScript modular monolith with Next.js, Postgres, Redis, and LinkedIn/Google OAuth.

---

## 11. Repo map (for walkthroughs)

| Path | Why it matters |
|------|----------------|
| `backend/src/modules/contentPlanning/agent2/` | Flagship multi-agent + tool RAG system |
| `backend/src/modules/contentPlanning/planEditChat/` | Streaming plan-edit agent |
| `backend/src/modules/postGeneration/` | Brief / writer / quality pipeline |
| `backend/src/modules/contentRepurpose/` | Docling client, queue, RAG agents |
| `services/docling-worker/` | Python document intelligence microservice |
| `inforgraphics_backend/src/modules/agentsV2/` | Infographic multi-agent compile pipeline |
| `docs/` | Architecture blueprints, prompt runbooks, tool specs |
| `backend/docker-compose.yml` | Local infra (Postgres, Redis, Docling, Bull Board, Mailpit) |
| `frontend/app/(dashboard)/` | Product surfaces for planning, creation, ghostwriter, repurpose |

---

## 12. Keywords for ATS / recruiter search

`LangChain` · `LangGraph` · `OpenAI` · `RAG` · `embeddings` · `multi-agent` · `tool calling` · `ReAct` · `SSE streaming` · `prompt engineering` · `LangSmith` · `Zod structured outputs` · `Docling` · `FastAPI` · `BullMQ` · `Redis` · `PostgreSQL` · `Prisma` · `Next.js` · `React` · `TypeScript` · `Express` · `OAuth` · `multi-tenant SaaS` · `document AI` · `LLM evaluation` · `agent observability` · `Applied AI` · `GenAI`

---

*This document describes the Naplinc codebase as implemented for portfolio and recruiting use. Keep claims aligned with features you personally designed, implemented, or owned when speaking with recruiters and hiring managers.*
