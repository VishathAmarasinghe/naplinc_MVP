import asyncio
import logging

from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import verify_internal_token
from app.models.schemas import ChunkRequest, ChunkResponse
from app.services.chunker_service import chunk_document

logger = logging.getLogger(__name__)

router = APIRouter(tags=["chunk"], dependencies=[Depends(verify_internal_token)])


@router.post("/v1/chunk", response_model=ChunkResponse)
async def chunk(body: ChunkRequest) -> ChunkResponse:
    try:
        return await asyncio.to_thread(
            chunk_document,
            body.file_id,
            body.docling_document,
            body.options,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Chunking failed for file %s", body.file_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chunking failed: {exc}",
        ) from exc
