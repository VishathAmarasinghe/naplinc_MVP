from __future__ import annotations

import logging
from typing import Any

from app.config import get_settings
from app.models.schemas import ChunkItem, ChunkMetadata, ChunkOptions, ChunkResponse

logger = logging.getLogger(__name__)


def _load_docling_document(docling_document: dict[str, Any]) -> Any:
    from docling_core.types.doc.document import DoclingDocument

    if hasattr(DoclingDocument, "model_validate"):
        return DoclingDocument.model_validate(docling_document)
    if hasattr(DoclingDocument, "load_from_dict"):
        return DoclingDocument.load_from_dict(docling_document)
    raise ValueError("Unsupported DoclingDocument loader")


def _build_hybrid_chunker(options: ChunkOptions) -> Any:
    from docling.chunking import HybridChunker

    settings = get_settings()
    max_tokens = options.max_tokens or settings.default_chunk_max_tokens

    if options.tokenizer == "openai":
        try:
            import tiktoken
            from docling_core.transforms.chunker.tokenizer.openai import OpenAITokenizer

            model = options.model or settings.openai_chunk_model
            tokenizer = OpenAITokenizer(
                tokenizer=tiktoken.encoding_for_model(model),
                max_tokens=max_tokens,
            )
            return HybridChunker(
                tokenizer=tokenizer,
                merge_peers=options.merge_peers,
            )
        except Exception as exc:
            logger.warning("OpenAI tokenizer unavailable, using default HybridChunker: %s", exc)

    return HybridChunker(merge_peers=options.merge_peers)


def _build_hierarchical_chunker(options: ChunkOptions) -> Any:
    from docling.chunking import HierarchicalChunker

    return HierarchicalChunker(merge_list_items=True)


def _extract_chunk_metadata(chunk: Any) -> ChunkMetadata:
    headings: list[str] = []
    element_types: list[str] = []
    page_numbers: list[int] = []

    meta = getattr(chunk, "meta", None)
    if meta is None:
        return ChunkMetadata()

    try:
        if hasattr(meta, "headings") and meta.headings:
            headings = [str(h) for h in meta.headings if h]
    except Exception:
        pass

    try:
        doc_items = getattr(meta, "doc_items", None) or getattr(meta, "docItems", None)
        if doc_items:
            for item in doc_items:
                label = getattr(item, "label", None) or getattr(item, "type", None)
                if label:
                    element_types.append(str(label))
                prov = getattr(item, "prov", None)
                if prov:
                    for p in prov:
                        page_no = getattr(p, "page_no", None) or getattr(p, "page", None)
                        if page_no is not None:
                            page_numbers.append(int(page_no))
    except Exception:
        pass

    return ChunkMetadata(
        headings=headings[:8],
        element_types=list(dict.fromkeys(element_types))[:12],
        page_numbers=sorted(set(page_numbers))[:20],
    )


def _estimate_token_count(text: str, chunker: Any) -> int | None:
    tokenizer = getattr(chunker, "tokenizer", None)
    if tokenizer is not None and hasattr(tokenizer, "count_tokens"):
        try:
            return int(tokenizer.count_tokens(text))
        except Exception:
            return None
    return max(1, len(text.split()))


def chunk_document(file_id: str, docling_document: dict[str, Any], options: ChunkOptions) -> ChunkResponse:
    document = _load_docling_document(docling_document)

    if options.chunker == "hierarchical":
        chunker = _build_hierarchical_chunker(options)
    else:
        chunker = _build_hybrid_chunker(options)

    chunks: list[ChunkItem] = []
    for index, chunk in enumerate(chunker.chunk(dl_doc=document)):
        text = getattr(chunk, "text", None) or str(chunk)
        contextualized = text
        if hasattr(chunker, "contextualize"):
            try:
                contextualized = chunker.contextualize(chunk=chunk)
            except Exception as exc:
                logger.debug("contextualize failed for chunk %s: %s", index, exc)

        chunks.append(
            ChunkItem(
                chunk_index=index,
                text=text,
                contextualized_text=contextualized,
                token_count=_estimate_token_count(contextualized, chunker),
                metadata=_extract_chunk_metadata(chunk),
            )
        )

    return ChunkResponse(file_id=file_id, chunks=chunks)
