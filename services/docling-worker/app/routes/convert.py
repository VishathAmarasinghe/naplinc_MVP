from fastapi import APIRouter, Depends

from app.auth import verify_internal_token
from app.config import get_settings
from app.models.schemas import ConvertRequest, ConvertResponse
from app.services.converter import convert_files
from app.services.paths import resolve_upload_path

router = APIRouter(tags=["convert"], dependencies=[Depends(verify_internal_token)])


@router.post("/v1/convert", response_model=ConvertResponse)
async def convert_documents(body: ConvertRequest) -> ConvertResponse:
    settings = get_settings()

    resolved_files = []
    for file_input in body.files:
        path = resolve_upload_path(file_input.storage_path)
        resolved_files.append((file_input, path))

    results = await convert_files(
        resolved_files,
        body.options,
        max_concurrent=settings.max_concurrent_conversions,
        timeout_seconds=settings.conversion_timeout_seconds,
    )

    return ConvertResponse(job_id=body.job_id, results=results)
