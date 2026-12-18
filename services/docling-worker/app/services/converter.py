from __future__ import annotations

import asyncio
import json
import logging
from pathlib import Path
from typing import Any

from app.models.schemas import ConvertFileInput, ConvertFileResult, ConvertOptions, FileMetadata

logger = logging.getLogger(__name__)

_conversion_semaphore: asyncio.Semaphore | None = None


def _get_semaphore(max_concurrent: int) -> asyncio.Semaphore:
    global _conversion_semaphore
    if _conversion_semaphore is None:
        _conversion_semaphore = asyncio.Semaphore(max(1, max_concurrent))
    return _conversion_semaphore


def _build_pdf_pipeline_options(options: ConvertOptions):
    from docling.datamodel.pipeline_options import PdfPipelineOptions

    pipeline_options = PdfPipelineOptions()
    pipeline_options.do_ocr = options.do_ocr

    if not options.do_ocr:
        return pipeline_options

    if options.ocr_engine == "tesseract":
        from docling.datamodel.pipeline_options import TesseractOcrOptions

        pipeline_options.ocr_options = TesseractOcrOptions()
    elif options.ocr_engine == "easyocr":
        from docling.datamodel.pipeline_options import EasyOcrOptions

        pipeline_options.ocr_options = EasyOcrOptions()
    else:
        try:
            from docling.datamodel.pipeline_options import RapidOcrOptions

            pipeline_options.ocr_options = RapidOcrOptions()
        except ImportError:
            logger.warning("RapidOCR not installed; OCR may use Docling defaults")

    return pipeline_options


def _build_document_converter(options: ConvertOptions):
    from docling.datamodel.base_models import InputFormat
    from docling.document_converter import DocumentConverter, PdfFormatOption

    try:
        pipeline_options = _build_pdf_pipeline_options(options)
        return DocumentConverter(
            format_options={
                InputFormat.PDF: PdfFormatOption(pipeline_options=pipeline_options),
            }
        )
    except Exception as exc:
        logger.warning("Failed to configure PDF pipeline options: %s", exc)
        if options.do_ocr:
            return DocumentConverter()
        raise RuntimeError(
            "Failed to initialize Docling PDF pipeline with OCR disabled"
        ) from exc


def _export_docling_json(document: Any) -> dict[str, Any]:
    if hasattr(document, "export_to_dict"):
        exported = document.export_to_dict()
        if isinstance(exported, dict):
            return exported
    if hasattr(document, "model_dump"):
        dumped = document.model_dump(mode="json")
        if isinstance(dumped, dict):
            return dumped
    if hasattr(document, "export_to_json"):
        raw = document.export_to_json()
        if isinstance(raw, str):
            parsed = json.loads(raw)
            if isinstance(parsed, dict):
                return parsed
    raise ValueError("Unable to serialize DoclingDocument to JSON")


def _guess_page_count(document: Any, markdown: str) -> int | None:
    pages = getattr(document, "pages", None)
    if pages is not None:
        try:
            return len(pages)
        except TypeError:
            pass
    if markdown:
        # Fallback heuristic for markdown export without page map
        return max(1, markdown.count("\n\n//") + 1)
    return None


def _convert_file_sync(
    path: Path,
    file_input: ConvertFileInput,
    options: ConvertOptions,
    converter: Any,
) -> ConvertFileResult:
    warnings: list[str] = []

    try:
        result = converter.convert(str(path))
        document = result.document
    except Exception as exc:
        logger.exception("Docling conversion failed for %s", path)
        return ConvertFileResult(
            file_id=file_input.file_id,
            success=False,
            error=str(exc),
        )

    markdown: str | None = None
    docling_document: dict[str, Any] | None = None

    if options.export_markdown:
        try:
            markdown = document.export_to_markdown()
        except Exception as exc:
            warnings.append(f"markdown_export_failed: {exc}")
            markdown = None

    if options.export_docling_json:
        try:
            docling_document = _export_docling_json(document)
        except Exception as exc:
            warnings.append(f"json_export_failed: {exc}")
            docling_document = None

    char_count = len(markdown) if markdown else None
    if char_count is None and docling_document:
        char_count = len(json.dumps(docling_document))

    metadata = FileMetadata(
        page_count=_guess_page_count(document, markdown or ""),
        title=file_input.filename,
        language_guess=None,
        parser="docling",
        warnings=warnings,
    )

    if not markdown and not docling_document:
        return ConvertFileResult(
            file_id=file_input.file_id,
            success=False,
            metadata=metadata,
            error="Conversion produced no markdown or document JSON",
        )

    return ConvertFileResult(
        file_id=file_input.file_id,
        success=True,
        metadata=metadata,
        markdown=markdown,
        docling_document=docling_document,
        char_count=char_count,
    )


def _convert_files_batch_sync(
    files: list[tuple[ConvertFileInput, Path]],
    options: ConvertOptions,
) -> list[ConvertFileResult]:
    """Convert multiple files reusing a single DocumentConverter (one pipeline init per batch)."""
    if not files:
        return []

    converter = _build_document_converter(options)
    logger.info(
        "Initialized Docling DocumentConverter for batch (%d file(s), do_ocr=%s)",
        len(files),
        options.do_ocr,
    )

    results: list[ConvertFileResult] = []
    for file_input, path in files:
        results.append(_convert_file_sync(path, file_input, options, converter))
    return results


async def convert_files(
    files: list[tuple[ConvertFileInput, Path]],
    options: ConvertOptions,
    *,
    max_concurrent: int,
    timeout_seconds: int,
) -> list[ConvertFileResult]:
    """Convert all files in one request using a shared DocumentConverter.

    max_concurrent limits simultaneous /v1/convert requests, not file splitting.
    """
    if not files:
        return []

    semaphore = _get_semaphore(max_concurrent)
    batch_timeout = timeout_seconds * max(1, len(files))

    async with semaphore:
        try:
            return await asyncio.wait_for(
                asyncio.to_thread(_convert_files_batch_sync, files, options),
                timeout=batch_timeout,
            )
        except asyncio.TimeoutError:
            return [
                ConvertFileResult(
                    file_id=file_input.file_id,
                    success=False,
                    error=f"Conversion timed out after {batch_timeout}s",
                )
                for file_input, _path in files
            ]
        except Exception as exc:
            logger.exception("Unexpected batch conversion error")
            return [
                ConvertFileResult(
                    file_id=file_input.file_id,
                    success=False,
                    error=str(exc),
                )
                for file_input, _path in files
            ]
