"""Fast lite extraction + chunking (no Docling)."""

from __future__ import annotations

import asyncio
import logging
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException

from app.auth import verify_internal_token
from app.config import get_settings
from app.models.schemas import (
    ChunkItem,
    ChunkMetadata,
    FileMetadata,
    LiteFileResult,
    LiteOptions,
    LiteProcessRequest,
    LiteProcessResponse,
    ConvertFileInput,
)
from app.services.lite_chunk import chunk_lite_text
from app.services.lite_extract import extract_lite, markdown_heading_mode
from app.services.paths import resolve_upload_path

logger = logging.getLogger(__name__)

router = APIRouter(tags=["lite"], dependencies=[Depends(verify_internal_token)])


def _fail(file_id: str, error: str) -> LiteFileResult:
    return LiteFileResult(file_id=file_id, success=False, error=error)


def process_lite_file(fi: ConvertFileInput, path: Path, options: LiteOptions) -> LiteFileResult:
    try:
        text, extra_meta, parser_label = extract_lite(path, fi.mime_type, fi.filename)
    except Exception as exc:
        logger.exception("Lite extract failed for %s", fi.file_id)
        return _fail(fi.file_id, str(exc))

    warnings = list(extra_meta.get("warnings") or [])
    stripped = text.strip()
    if not stripped:
        return LiteFileResult(
            file_id=fi.file_id,
            success=False,
            metadata=FileMetadata(parser=parser_label, warnings=warnings),
            error="No extractable text",
        )

    is_md = markdown_heading_mode(path, fi.mime_type)
    raw_chunks = chunk_lite_text(
        stripped,
        max_chars=options.max_chars,
        overlap=options.overlap,
        is_markdown=is_md,
    )
    if not raw_chunks and stripped:
        raw_chunks = [
            {
                "chunk_index": 0,
                "text": stripped,
                "contextualized_text": stripped,
                "token_count": max(1, len(stripped) // 4),
                "metadata": {
                    "headings": [],
                    "element_types": ["lite_fallback"],
                    "page_numbers": [],
                },
            }
        ]

    chunks: list[ChunkItem] = []
    for c in raw_chunks:
        md_raw = c.get("metadata") or {}
        headings = list(md_raw.get("headings") or [])
        element_types = list(md_raw.get("element_types") or md_raw.get("elementTypes") or [])
        page_numbers = list(md_raw.get("page_numbers") or md_raw.get("pageNumbers") or [])
        chunks.append(
            ChunkItem(
                chunk_index=int(c["chunk_index"]),
                text=c["text"],
                contextualized_text=c["contextualized_text"],
                token_count=c.get("token_count"),
                metadata=ChunkMetadata(
                    headings=headings,
                    element_types=element_types,
                    page_numbers=page_numbers,
                ),
            )
        )

    page_count = extra_meta.get("page_count")
    slide_count = extra_meta.get("slide_count")
    meta = FileMetadata(
        page_count=page_count if page_count is not None else slide_count,
        parser=parser_label,
        warnings=warnings,
    )

    return LiteFileResult(
        file_id=fi.file_id,
        success=True,
        metadata=meta,
        markdown=stripped,
        chunks=chunks,
        char_count=len(stripped),
    )


async def _bounded_run(
    sem: asyncio.Semaphore,
    fi: ConvertFileInput,
    path: Path,
    options: LiteOptions,
) -> LiteFileResult:
    async with sem:
        return await asyncio.to_thread(process_lite_file, fi, path, options)


@router.post("/v1/lite/process", response_model=LiteProcessResponse)
async def lite_process(body: LiteProcessRequest) -> LiteProcessResponse:
    settings = get_settings()
    sem = asyncio.Semaphore(max(1, settings.max_concurrent_conversions))

    async def run_one(fi: ConvertFileInput) -> LiteFileResult:
        try:
            path = resolve_upload_path(fi.storage_path)
        except HTTPException as exc:
            detail = exc.detail
            err = detail if isinstance(detail, str) else str(detail)
            return _fail(fi.file_id, err)
        return await _bounded_run(sem, fi, path, body.options)

    results = await asyncio.gather(*(run_one(fi) for fi in body.files))
    return LiteProcessResponse(job_id=body.job_id, results=list(results))
