"""Fetch public web pages via Jina Reader API with optional Playwright fallback."""

from __future__ import annotations

import asyncio
import logging
from typing import Any
from urllib.parse import urlparse

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)

MIN_USABLE_TEXT_CHARS = 200


def _jina_target_url(page_url: str) -> str:
    base = get_settings().jina_reader_base_url.rstrip("/")
    return f"{base}/{page_url.strip()}"


async def fetch_via_jina(page_url: str, client: httpx.AsyncClient) -> tuple[str, dict[str, Any]]:
    settings = get_settings()
    if not settings.jina_api_key.strip():
        raise RuntimeError("JINA_API_KEY is not configured")

    headers = {
        "Authorization": f"Bearer {settings.jina_api_key.strip()}",
        "X-Return-Format": "markdown",
        "Accept": "text/plain, text/markdown, application/json",
    }
    target = _jina_target_url(page_url)
    timeout = httpx.Timeout(settings.web_fetch_timeout_seconds, connect=30.0)
    resp = await client.get(target, headers=headers, timeout=timeout, follow_redirects=True)
    resp.raise_for_status()
    text = (resp.text or "").strip()
    meta: dict[str, Any] = {
        "parser": "jina",
        "status_code": resp.status_code,
        "warnings": [],
    }
    title = resp.headers.get("X-Title") or resp.headers.get("x-title")
    if title:
        meta["title"] = title
    return text, meta


async def fetch_via_playwright(page_url: str) -> tuple[str, dict[str, Any]]:
    from playwright.async_api import async_playwright

    warnings: list[str] = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        try:
            page = await browser.new_page()
            await page.goto(page_url, wait_until="domcontentloaded", timeout=60_000)
            await page.wait_for_timeout(1500)
            title = await page.title()
            text = await page.evaluate(
                """() => {
                  const main = document.querySelector('article, main, [role="main"]');
                  const root = main || document.body;
                  return (root && root.innerText) ? root.innerText : document.body.innerText;
                }"""
            )
            body = (text or "").strip()
            if not body:
                warnings.append("playwright_empty_inner_text")
            meta: dict[str, Any] = {"parser": "playwright", "warnings": warnings}
            if title:
                meta["title"] = title
            return body, meta
        finally:
            await browser.close()


async def fetch_page_markdown(page_url: str) -> tuple[str, dict[str, Any], str]:
    """
    Returns (markdown_text, metadata, parser_label).
    Tries Jina first; uses Playwright when Jina fails or text is too short (if enabled).
    """
    settings = get_settings()
    parsed = urlparse(page_url)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("Only http(s) URLs are supported")

    errors: list[str] = []
    async with httpx.AsyncClient() as client:
        try:
            text, meta = await fetch_via_jina(page_url, client)
            if len(text) >= MIN_USABLE_TEXT_CHARS:
                return text, meta, str(meta.get("parser", "jina"))
            errors.append(f"jina_short_content:{len(text)}")
        except Exception as exc:
            logger.warning("Jina fetch failed for %s: %s", page_url, exc)
            errors.append(f"jina_error:{exc}")

    if settings.web_fetch_playwright_fallback:
        try:
            text, meta = await fetch_via_playwright(page_url)
            meta = {**meta, "warnings": [*meta.get("warnings", []), *errors]}
            if len(text) >= 80:
                return text, meta, "playwright"
            errors.append(f"playwright_short_content:{len(text)}")
        except Exception as exc:
            logger.exception("Playwright fetch failed for %s", page_url)
            errors.append(f"playwright_error:{exc}")

    raise RuntimeError(
        errors[-1] if errors else "Could not extract readable content from this page"
    )


def fetch_page_markdown_sync(page_url: str) -> tuple[str, dict[str, Any], str]:
    return asyncio.run(fetch_page_markdown(page_url))
