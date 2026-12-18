# Carousel Maker API

Dedicated backend for the Carousel Maker editor (`carousel_maker_frontend`). Runs separately from the main Naplinc `backend/`.

## Databases

| App | Database | Port |
|-----|----------|------|
| Main `backend/` | `naplinc` | 5433 |
| `carouse_maker_backend/` | `carousel_maker` | 5433 |

Both use the same Postgres container (`backend/docker-compose.yml`). Only the database name differs.

## Setup

1. Start Postgres:

```bash
cd backend && docker compose up -d postgres
```

2. Copy env and create the carousel database (skip if you recreated Postgres with a fresh volume — init script creates it automatically):

```bash
cp .env.example .env
npm run db:create
```

3. Apply schema and seed:

```bash
npm run prisma:push
npm run seed
```

Or run everything in one step:

```bash
npm run db:setup
```

4. Start the API (port **5510**):

```bash
npm run dev
```

### Existing Postgres volume

Init scripts only run on first container start. If `carousel_maker` does not exist yet, run `npm run db:create` once.

## Endpoints

- `GET /api/color-palettes` — palettes grouped by variant (dark, light, vibrant, pastel, muted)
- `GET /api/color-palettes/:paletteId` — single palette
- `GET /api/font-combos?category=all` — font combinations (`category`: `featured`, `classic`, `modern`, `impactful`, `playful`, `creative`, `handwritten`, `techy`)
- `GET /api/font-combos/:comboId` — single font combo

## Frontend

```
NEXT_PUBLIC_CAROUSEL_API_URL=http://localhost:5510/api
```
