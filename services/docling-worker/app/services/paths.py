from pathlib import Path

from fastapi import HTTPException, status

from app.config import get_settings


def resolve_upload_path(storage_path: str) -> Path:
    """
    Resolve a storage path safely under UPLOADS_ROOT.
    Accepts absolute paths (docker) or paths relative to UPLOADS_ROOT (e.g. workspaces/uuid.pdf).
    """
    settings = get_settings()
    root = settings.uploads_root.resolve()

    raw = storage_path.strip()
    if not raw:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="storagePath is required",
        )

    candidate = Path(raw)
    if not candidate.is_absolute():
        candidate = root / candidate
    resolved = candidate.resolve()

    try:
        resolved.relative_to(root)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="storagePath must be inside UPLOADS_ROOT",
        ) from exc

    if not resolved.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"File not found: {resolved.name}",
        )

    return resolved
