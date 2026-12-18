"""Character-based chunking for lite-extracted plain / markdown text."""

from __future__ import annotations

import re
from typing import Any


def _heading_from_markdown_line(line: str) -> str | None:
    line = line.strip()
    m = re.match(r"^(#{1,6})\s+(.+)$", line)
    if m:
        return m.group(2).strip()
    return None


def chunk_lite_text(
    text: str,
    *,
    max_chars: int = 1800,
    overlap: int = 200,
    is_markdown: bool = False,
) -> list[dict[str, Any]]:
    text = text.strip()
    if not text:
        return []

    paragraphs = re.split(r"\n\s*\n+", text)
    paragraphs = [p.strip() for p in paragraphs if p.strip()]

    if not paragraphs:
        return []

    current_heading: str | None = None
    chunks: list[dict[str, Any]] = []
    buf: list[str] = []
    buf_len = 0
    chunk_index = 0

    def flush() -> None:
        nonlocal buf, buf_len, chunk_index
        if not buf:
            return
        body = "\n\n".join(buf).strip()
        if not body:
            buf = []
            buf_len = 0
            return
        headings = [current_heading] if current_heading else []
        ctx = f"{current_heading}\n\n{body}" if current_heading else body
        chunks.append(
            {
                "chunk_index": chunk_index,
                "text": body,
                "contextualized_text": ctx,
                "token_count": max(1, len(body) // 4),
                "metadata": {
                    "headings": headings,
                    "element_types": ["lite_text"],
                    "page_numbers": [],
                },
            }
        )
        chunk_index += 1
        # overlap: keep tail of buffer
        joined = "\n\n".join(buf)
        if overlap > 0 and len(joined) > overlap:
            tail = joined[-overlap:].lstrip()
            buf = [tail] if tail else []
            buf_len = len(tail)
        else:
            buf = []
            buf_len = 0

    for para in paragraphs:
        if is_markdown:
            lines = para.split("\n")
            for line in lines:
                h = _heading_from_markdown_line(line)
                if h:
                    current_heading = h
            # if whole para is one heading line
            if len(lines) == 1:
                h2 = _heading_from_markdown_line(lines[0])
                if h2:
                    current_heading = h2
                    continue

        plen = len(para)
        if buf_len + plen + 2 > max_chars and buf:
            flush()
        if plen > max_chars:
            # oversized paragraph: hard split
            start = 0
            while start < plen:
                piece = para[start : start + max_chars].strip()
                start += max_chars - overlap
                if not piece:
                    continue
                headings = [current_heading] if current_heading else []
                ctx = f"{current_heading}\n\n{piece}" if current_heading else piece
                chunks.append(
                    {
                        "chunk_index": chunk_index,
                        "text": piece,
                        "contextualized_text": ctx,
                        "token_count": max(1, len(piece) // 4),
                        "metadata": {
                            "headings": headings,
                            "element_types": ["lite_text"],
                            "page_numbers": [],
                        },
                    }
                )
                chunk_index += 1
            buf = []
            buf_len = 0
            continue

        buf.append(para)
        buf_len += plen + (2 if buf_len else 0)

    flush()

    # renumber indices densely
    for i, ch in enumerate(chunks):
        ch["chunk_index"] = i

    return chunks
