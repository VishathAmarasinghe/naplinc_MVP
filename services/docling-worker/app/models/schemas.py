from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

_API_MODEL_CONFIG = ConfigDict(populate_by_name=True, ser_json_by_alias=True)


class ConvertOptions(BaseModel):
    model_config = _API_MODEL_CONFIG

    do_ocr: bool = Field(default=False, alias="doOcr")
    ocr_engine: Literal["rapidocr", "tesseract", "easyocr"] = Field(
        default="rapidocr", alias="ocrEngine"
    )
    export_markdown: bool = Field(default=True, alias="exportMarkdown")
    export_docling_json: bool = Field(default=True, alias="exportDoclingJson")


class ConvertFileInput(BaseModel):
    model_config = _API_MODEL_CONFIG

    file_id: str = Field(alias="fileId")
    filename: str
    mime_type: str | None = Field(default=None, alias="mimeType")
    storage_path: str = Field(alias="storagePath")

class ConvertRequest(BaseModel):
    model_config = _API_MODEL_CONFIG

    job_id: str = Field(alias="jobId")
    files: list[ConvertFileInput]
    options: ConvertOptions = Field(default_factory=ConvertOptions)

class FileMetadata(BaseModel):
    model_config = _API_MODEL_CONFIG

    page_count: int | None = Field(default=None, alias="pageCount")
    title: str | None = None
    language_guess: str | None = Field(default=None, alias="languageGuess")
    parser: str = "docling"
    warnings: list[str] = Field(default_factory=list)

class ConvertFileResult(BaseModel):
    model_config = _API_MODEL_CONFIG

    file_id: str = Field(alias="fileId")
    success: bool
    metadata: FileMetadata | None = None
    markdown: str | None = None
    docling_document: dict[str, Any] | None = Field(default=None, alias="doclingDocument")
    char_count: int | None = Field(default=None, alias="charCount")
    error: str | None = None

class ConvertResponse(BaseModel):
    model_config = _API_MODEL_CONFIG

    job_id: str = Field(alias="jobId")
    results: list[ConvertFileResult]

class ChunkOptions(BaseModel):
    model_config = _API_MODEL_CONFIG

    chunker: Literal["hybrid", "hierarchical"] = "hybrid"
    tokenizer: Literal["default", "openai"] = "default"
    model: str = "gpt-4o"
    max_tokens: int = Field(default=512, alias="maxTokens")
    merge_peers: bool = Field(default=True, alias="mergePeers")
    repeat_table_header: bool = Field(default=True, alias="repeatTableHeader")

class ChunkRequest(BaseModel):
    model_config = _API_MODEL_CONFIG

    file_id: str = Field(alias="fileId")
    docling_document: dict[str, Any] = Field(alias="doclingDocument")
    options: ChunkOptions = Field(default_factory=ChunkOptions)

class ChunkMetadata(BaseModel):
    model_config = _API_MODEL_CONFIG

    headings: list[str] = Field(default_factory=list)
    element_types: list[str] = Field(default_factory=list, alias="elementTypes")
    page_numbers: list[int] = Field(default_factory=list, alias="pageNumbers")

class ChunkItem(BaseModel):
    model_config = _API_MODEL_CONFIG

    chunk_index: int = Field(alias="chunkIndex")
    text: str
    contextualized_text: str = Field(alias="contextualizedText")
    token_count: int | None = Field(default=None, alias="tokenCount")
    metadata: ChunkMetadata = Field(default_factory=ChunkMetadata)

class ChunkResponse(BaseModel):
    model_config = _API_MODEL_CONFIG

    file_id: str = Field(alias="fileId")
    chunks: list[ChunkItem]

class HealthResponse(BaseModel):
    model_config = _API_MODEL_CONFIG

    status: Literal["ok"] = "ok"
    service: str = "docling-worker"
    version: str = "1.0.0"
    docling_available: bool = Field(alias="doclingAvailable")


class LiteOptions(BaseModel):
    """Fast path: character-based chunking after plain-text extraction (no Docling)."""

    model_config = _API_MODEL_CONFIG

    max_chars: int = Field(default=1800, alias="maxChars", ge=400, le=12000)
    overlap: int = Field(default=200, ge=0, le=2000)


class LiteFileResult(BaseModel):
    model_config = _API_MODEL_CONFIG

    file_id: str = Field(alias="fileId")
    success: bool
    metadata: FileMetadata | None = None
    markdown: str | None = None
    chunks: list[ChunkItem] = Field(default_factory=list)
    char_count: int | None = Field(default=None, alias="charCount")
    error: str | None = None


class LiteProcessRequest(BaseModel):
    model_config = _API_MODEL_CONFIG

    job_id: str = Field(alias="jobId")
    files: list[ConvertFileInput]
    options: LiteOptions = Field(default_factory=LiteOptions)


class LiteProcessResponse(BaseModel):
    model_config = _API_MODEL_CONFIG

    job_id: str = Field(alias="jobId")
    results: list[LiteFileResult]


class WebUrlInput(BaseModel):
    model_config = _API_MODEL_CONFIG

    file_id: str = Field(alias="fileId")
    url: str
    filename: str | None = None


class WebProcessRequest(BaseModel):
    model_config = _API_MODEL_CONFIG

    job_id: str = Field(alias="jobId")
    urls: list[WebUrlInput]
    options: LiteOptions = Field(default_factory=LiteOptions)
