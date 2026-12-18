from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    host: str = Field(default="0.0.0.0", alias="HOST")
    port: int = Field(default=8080, alias="PORT")
    log_level: str = Field(default="info", alias="LOG_LEVEL")

    internal_token: str = Field(default="", alias="INTERNAL_TOKEN")
    uploads_root: Path = Field(default=Path("/data/uploads"), alias="UPLOADS_ROOT")

    max_concurrent_conversions: int = Field(default=1, alias="MAX_CONCURRENT_CONVERSIONS")
    conversion_timeout_seconds: int = Field(default=300, alias="CONVERSION_TIMEOUT_SECONDS")
    default_chunk_max_tokens: int = Field(default=512, alias="DEFAULT_CHUNK_MAX_TOKENS")
    openai_chunk_model: str = Field(default="gpt-4o", alias="OPENAI_CHUNK_MODEL")

    jina_api_key: str = Field(default="", alias="JINA_API_KEY")
    jina_reader_base_url: str = Field(default="https://r.jina.ai", alias="JINA_READER_BASE_URL")
    web_fetch_timeout_seconds: int = Field(default=120, alias="WEB_FETCH_TIMEOUT_SECONDS")
    web_fetch_playwright_fallback: bool = Field(default=True, alias="WEB_FETCH_PLAYWRIGHT_FALLBACK")


@lru_cache
def get_settings() -> Settings:
    return Settings()
