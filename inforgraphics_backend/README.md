# Infographics Backend

Standalone API for the LinkedIn infographics generator.

## Setup

```bash
cd inforgraphics_backend
cp .env.example .env
npm install
npm run infra:up
npm run db:push
npm run dev
```

Runs on **http://localhost:4100** by default.

## Database

Separate PostgreSQL instance on port **5434**, database `naplinc_infographics`.

```
DATABASE_URL=postgresql://infographics:infographics_password@localhost:5434/naplinc_infographics?schema=public
```

## API

- `GET /health`
- `GET /api/projects`
- `POST /api/projects`
- `GET /api/projects/:id`
- `PATCH /api/projects/:id`
- `POST /api/projects/:id/generate/plan`
- `POST /api/projects/:id/recompile`
- `POST /api/projects/compile`

Set `OPENAI_API_KEY` for LLM content planning; without it, a deterministic fallback plan is used.
