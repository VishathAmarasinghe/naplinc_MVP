"""Fast text extraction without Docling — format-specific parsers."""

from __future__ import annotations

import logging
import re
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)


def markdown_heading_mode(path: Path, mime_type: str | None) -> bool:
    """Use '#' heading rules when chunking markdown sources."""
    return _guess_kind(path, mime_type) == "md" or "markdown" in (mime_type or "").lower()


def _guess_kind(path: Path, mime_type: str | None) -> str:
    mt = (mime_type or "").lower().strip()
    suf = path.suffix.lower()
    if ".pdf" in suf or "pdf" in mt:
        return "pdf"
    if suf == ".docx" or "wordprocessingml.document" in mt:
        return "docx"
    if suf == ".pptx" or "presentationml.presentation" in mt:
        return "pptx"
    if suf == ".txt" or mt == "text/plain":
        return "txt"
    if suf == ".md" or "markdown" in mt:
        return "md"
    if suf == ".rtf" or "rtf" in mt:
        return "rtf"
    # Filename fallback
    return suf.lstrip(".") if suf else "unknown"


def extract_pdf_text(path: Path) -> tuple[str, dict[str, Any]]:
    from pypdf import PdfReader

    reader = PdfReader(str(path))
    texts: list[str] = []
    warnings: list[str] = []
    page_count = len(reader.pages)
    for i, page in enumerate(reader.pages):
        try:
            t = page.extract_text() or ""
        except Exception as exc:
            warnings.append(f"page_{i}_extract_error: {exc}")
            t = ""
        if t.strip():
            texts.append(t.strip())
    merged = "\n\n".join(texts)
    meta: dict[str, Any] = {"page_count": page_count}
    if page_count and not merged.strip():
        warnings.append("pdf_text_layer_empty_or_unreadable")
    return merged, {"warnings": warnings, **meta}


def extract_docx_text(path: Path) -> tuple[str, dict[str, Any]]:
    import docx

    doc = docx.Document(str(path))
    parts: list[str] = []
    heading_trail: list[tuple[int, str]] = []
    warnings: list[str] = []

    for para in doc.paragraphs:
        text = (para.text or "").strip()
        style = (para.style.name if para.style else "") or ""
        lvl = 0
        if style.startswith("Heading"):
            m = re.match(r"Heading\s*(\d*)", style, re.I)
            if m:
                try:
                    lvl = int(m.group(1) or "1")
                except ValueError:
                    lvl = 1
            else:
                lvl = 1
            heading_trail = [(lvl, text)] if text else heading_trail
            if text:
                parts.append("#" * max(1, min(lvl, 6)) + " " + text)
            continue
        if text:
            parts.append(text)

    # Tables (simple cell text)
    try:
        for tbl in doc.tables:
            rows_txt: list[str] = []
            for row in tbl.rows:
                cells = " | ".join((c.text or "").strip() for c in row.cells)
                if cells.strip():
                    rows_txt.append(cells.strip())
            if rows_txt:
                parts.append("\n".join(rows_txt))
    except Exception as exc:
        warnings.append(f"tables_partial: {exc}")

    merged = "\n\n".join(parts)
    meta: dict[str, Any] = {"warnings": warnings}
    if heading_trail:
        meta["headings_seen"] = heading_trail[:50]
    return merged, meta


def extract_pptx_text(path: Path) -> tuple[str, dict[str, Any]]:
    from pptx import Presentation

    prs = Presentation(str(path))
    chunks: list[str] = []
    warnings: list[str] = []
    for i, slide in enumerate(prs.slides):
        slide_parts: list[str] = []
        try:
            for shape in slide.shapes:
                if hasattr(shape, "text") and shape.text:
                    t = shape.text.strip()
                    if t:
                        slide_parts.append(t)
        except Exception as exc:
            warnings.append(f"slide_{i}: {exc}")
        if slide_parts:
            chunks.append(f"--- Slide {i + 1} ---\n" + "\n".join(slide_parts))
    merged = "\n\n".join(chunks)
    return merged, {"slide_count": len(prs.slides), "warnings": warnings}


def extract_txt(path: Path) -> tuple[str, dict[str, Any]]:
    raw = path.read_bytes()
    for enc in ("utf-8", "utf-8-sig", "latin-1"):
        try:
            return raw.decode(enc), {"encoding": enc}
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace"), {"encoding": "utf-8-replace"}


def extract_md(path: Path) -> tuple[str, dict[str, Any]]:
    import mistune

    text, meta = extract_txt(path)
    # Keep markdown source for heading-aware chunking; depend on mistune for pipeline parity.
    return text, {**meta, "format": "markdown", "markdown_lib": f"mistune {mistune.__version__}"}


def extract_rtf(path: Path) -> tuple[str, dict[str, Any]]:
    from striprtf.striprtf import rtf_to_text

    raw = path.read_text(encoding="utf-8", errors="replace")
    plain = rtf_to_text(raw)
    return plain.strip(), {"format": "rtf"}


def extract_lite(path: Path, mime_type: str | None, filename: str) -> tuple[str, dict[str, Any], str]:
    """
    Returns (text, extra_meta, parser_label).
    """
    kind = _guess_kind(path, mime_type)

    try:
        if kind == "pdf":
            text, meta = extract_pdf_text(path)
            return text, {**meta, "parser": "pypdf"}, "pypdf"
        if kind == "docx":
            text, meta = extract_docx_text(path)
            return text, {**meta, "parser": "python-docx"}, "python-docx"
        if kind == "pptx":
            text, meta = extract_pptx_text(path)
            return text, {**meta, "parser": "python-pptx"}, "python-pptx"
        if kind == "txt":
            text, meta = extract_txt(path)
            return text, {**meta, "parser": "plain"}, "text"
        if kind == "md":
            text, meta = extract_md(path)
            return text, {**meta, "parser": "markdown"}, "markdown"
        if kind == "rtf":
            text, meta = extract_rtf(path)
            return text, {**meta, "parser": "striprtf"}, "striprtf"
    except Exception as exc:
        logger.exception("Lite extract failed for %s", path)
        raise RuntimeError(str(exc)) from exc

    raise ValueError(f"Unsupported file type for lite extract: {kind} ({filename})")
