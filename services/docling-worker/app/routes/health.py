from fastapi import APIRouter

from app.models.schemas import HealthResponse

router = APIRouter(tags=["health"])


def _docling_import_ok() -> bool:
    try:
        import docling  # noqa: F401

        return True
    except ImportError:
        return False


@router.get("/v1/health", response_model=HealthResponse)
@router.post("/v1/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(docling_available=_docling_import_ok())
