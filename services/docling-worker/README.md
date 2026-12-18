# Naplinc Docling Worker

Python **FastAPI** service for **Generate From Documents**. Converts uploaded files with [Docling](https://github.com/DS4SD/docling) and returns structure-aware chunks for the Node backend.

Architecture: [`docs/GENERATE_FROM_DOCUMENTS_BACKEND.md`](../../docs/GENERATE_FROM_DOCUMENTS_BACKEND.md)

## Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET/POST | `/v1/health` | No | Liveness + Docling import check |
| POST | `/v1/convert` | `X-Internal-Token` | Convert files under `UPLOADS_ROOT` |
| POST | `/v1/chunk` | `X-Internal-Token` | Hybrid/hierarchical chunking from Docling JSON |

OpenAPI docs: `http://localhost:8080/docs`

## Local development

```bash
cd services/docling-worker
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Point UPLOADS_ROOT at backend uploads (absolute path)
export UPLOADS_ROOT="/path/to/naplinc/backend/uploads"
export INTERNAL_TOKEN=dev-docling-token
uvicorn app.main:app --reload --host 0.0.0.0 --port 8080
```

### Example: convert a workspace PDF

```bash
curl -s -X POST http://localhost:8080/v1/convert \
  -H "Content-Type: application/json" \
  -H "X-Internal-Token: dev-docling-token" \
  -d '{
    "jobId": "test-job",
    "files": [{
      "fileId": "f1",
      "filename": "sample.pdf",
      "mimeType": "application/pdf",
      "storagePath": "workspaces/YOUR-UUID.pdf"
    }],
    "options": { "doOcr": false, "exportMarkdown": true, "exportDoclingJson": true }
  }' | jq '.results[0] | {success, charCount, error}'
```

`storagePath` must resolve under `UPLOADS_ROOT` (e.g. `workspaces/<uuid>.pdf`).

## Docker (recommended)

From `backend/`:

```bash
docker compose up -d docling-worker
```

Builds `services/docling-worker`, mounts `backend/uploads` read-only at `/data/uploads`, exposes port **8080**.

First build downloads Docling models and can take several minutes.

## Environment

| Variable | Default | Description |
|----------|---------|-------------|
| `HOST` | `0.0.0.0` | Bind host |
| `PORT` | `8080` | Bind port |
| `INTERNAL_TOKEN` | _(empty)_ | If set, required on `/v1/convert` and `/v1/chunk` |
| `UPLOADS_ROOT` | `/data/uploads` | Root for `storagePath` validation |
| `MAX_CONCURRENT_CONVERSIONS` | `1` | Parallel conversions per process |
| `CONVERSION_TIMEOUT_SECONDS` | `300` | Per-file timeout |
| `DEFAULT_CHUNK_MAX_TOKENS` | `512` | HybridChunker default |
| `OPENAI_CHUNK_MODEL` | `gpt-4o` | When `tokenizer=openai` on `/v1/chunk` |

## Node integration (next step)

Add to `backend/.env`:

```env
DOCLING_SERVICE_URL=http://localhost:8080
DOCLING_INTERNAL_TOKEN=dev-docling-token
DOCLING_REQUEST_TIMEOUT_MS=300000
```

The Node `contentRepurpose` module will call this service during the **Analyze** job.

## Notes

- **OCR** (`doOcr: true`) needs extra Docling OCR dependencies; start with `false` for text-based PDFs.
- Large `doclingDocument` JSON in `/v1/chunk` bodies can be heavy; later store JSON on disk/S3 and pass a path reference.
- Scale horizontally by running multiple worker containers behind a load balancer with a job queue.
