import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routes import chunk, convert, health, lite, web

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title="Naplinc Docling Worker",
        description="Document conversion and chunking for Generate From Documents",
        version="1.0.0",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(convert.router)
    app.include_router(chunk.router)
    app.include_router(lite.router)
    app.include_router(web.router)

    @app.get("/")
    async def root() -> dict[str, str]:
        return {"service": "docling-worker", "docs": "/docs"}

    logging.getLogger(__name__).info(
        "Docling worker ready (uploads_root=%s, port=%s)",
        settings.uploads_root,
        settings.port,
    )

    return app


app = create_app()
