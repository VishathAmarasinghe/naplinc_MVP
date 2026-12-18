"""Web page fetch + lite chunking for Generate from Web Content."""

from __future__ import annotations

import asyncio
import logging
from urllib.parse import urlparse

from fastapi import APIRouter, Depends

from app.auth import verify_internal_token
from app.config import get_settings
from app.models.schemas import (
    ChunkItem,
    ChunkMetadata,
    FileMetadata,
    LiteFileResult,
    LiteOptions,
    LiteProcessResponse,
    WebProcessRequest,
    WebUrlInput,
)
from app.services.lite_chunk import chunk_lite_text
from app.services.web_fetch import fetch_page_markdown

logger = logging.getLogger(__name__)

router = APIRouter(tags=["web"], dependencies=[Depends(verify_internal_token)])


def _fail(file_id: str, error: str) -> LiteFileResult:
    return LiteFileResult(file_id=file_id, success=False, error=error)


async def process_web_url(item: WebUrlInput, options: LiteOptions) -> LiteFileResult:
    page_url = item.url.strip()
    try:
        text, extra_meta, parser_label = await fetch_page_markdown(page_url)
    except Exception as exc:
        logger.exception("Web fetch failed for %s", item.file_id)
        return _fail(item.file_id, str(exc))

    warnings = list(extra_meta.get("warnings") or [])
    stripped = text.strip()
    if not stripped:
        return LiteFileResult(
            file_id=item.file_id,
            success=False,
            metadata=FileMetadata(parser=parser_label, warnings=warnings),
            error="No extractable text from page",
        )

    raw_chunks = chunk_lite_text(
        stripped,
        max_chars=options.max_chars,
        overlap=options.overlap,
        is_markdown=True,
    )
    if not raw_chunks and stripped:
        piece = stripped[: options.max_chars]
        raw_chunks = [
            {
                "chunk_index": 0,
                "text": piece,
                "contextualized_text": piece,
                "token_count": max(1, len(piece) // 4),
                "metadata": {
                    "headings": [],
                    "element_types": ["web_fallback"],
                    "page_numbers": [],
                },
            }
        ]

    chunks: list[ChunkItem] = []
    for c in raw_chunks:
        md_raw = c.get("metadata") or {}
        chunks.append(
            ChunkItem(
                chunk_index=int(c["chunk_index"]),
                text=c["text"],
                contextualized_text=c["contextualized_text"],
                token_count=c.get("token_count"),
                metadata=ChunkMetadata(
                    headings=list(md_raw.get("headings") or []),
                    element_types=list(md_raw.get("element_types") or ["web_text"]),
                    page_numbers=[],
                ),
            )
        )

    title = extra_meta.get("title")
    if isinstance(title, str):
        warnings.append(f"title:{title[:200]}")

    return LiteFileResult(
        file_id=item.file_id,
        success=True,
        metadata=FileMetadata(parser=parser_label, warnings=warnings, title=title if isinstance(title, str) else None),
        markdown=stripped,
        chunks=chunks,
        char_count=len(stripped),
    )


async def _bounded_run(
    sem: asyncio.Semaphore,
    item: WebUrlInput,
    options: LiteOptions,
) -> LiteFileResult:
    async with sem:
        return await process_web_url(item, options)


@router.post("/v1/web/process", response_model=LiteProcessResponse)
async def web_process(body: WebProcessRequest) -> LiteProcessResponse:
    settings = get_settings()
    sem = asyncio.Semaphore(max(1, settings.max_concurrent_conversions))
    results = await asyncio.gather(
        *(_bounded_run(sem, item, body.options) for item in body.urls)
    )
    return LiteProcessResponse(job_id=body.job_id, results=list(results))
