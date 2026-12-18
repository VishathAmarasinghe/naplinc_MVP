import fs from "fs/promises";
import path from "path";
import WordExtractor = require("word-extractor");
import { config } from "../../shared/config";

type ExtractResult = {
  text: string;
  title?: string;
};

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTitle(html: string): string | undefined {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = m?.[1]?.trim();
  return title ? title.slice(0, 240) : undefined;
}

export async function fetchLinkContent(url: string): Promise<ExtractResult> {
  const res = await fetch(url, {
    method: "GET",
    redirect: "follow",
    headers: {
      "User-Agent": "NaplincContentPlanner/1.0",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch link (${res.status})`);
  }
  const html = await res.text();
  const text = stripHtml(html);
  const title = extractTitle(html);
  if (!text) {
    throw new Error("Fetched link has no readable text");
  }
  return {
    text: text.slice(0, 200000),
    title,
  };
}

export async function fetchLinkContentWithRetry(
  url: string,
  retries: number = 2
): Promise<ExtractResult> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fetchLinkContent(url);
    } catch (e) {
      lastError = e;
      if (attempt < retries) {
        const delayMs = 500 * (attempt + 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Link fetch failed");
}

type AssetExtractResult = {
  status: "parsed" | "unsupported" | "failed";
  parser: string;
  text?: string;
  pageCount?: number;
  reason?: string;
};

const MAX_EXTRACTED_TEXT_CHARS = 200000;
const wordExtractor = new WordExtractor();
const pdfExtractModule = require("pdf.js-extract");

function normalizeExtractedText(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, MAX_EXTRACTED_TEXT_CHARS);
}

async function extractPdfText(localPath: string): Promise<{ text: string; pageCount: number }> {
  const PDFExtractCtor = await Promise.resolve(pdfExtractModule);
  const pdfExtractor = new PDFExtractCtor();
  const extracted = await pdfExtractor.extract(localPath, {
    normalizeWhitespace: true,
  });
  const fullText = (extracted.pages || [])
    .map((page: any) =>
      Array.isArray(page?.content)
        ? page.content.map((item: any) => String(item?.str || "")).join(" ")
        : ""
    )
    .join("\n\n");
  return {
    text: normalizeExtractedText(fullText),
    pageCount: Array.isArray(extracted.pages) ? extracted.pages.length : 0,
  };
}

async function extractWordText(localPath: string): Promise<string> {
  const document = await wordExtractor.extract(localPath);
  const sections = [
    document.getBody?.() || "",
    document.getFootnotes?.() || "",
    document.getEndnotes?.() || "",
    document.getHeaders?.() || "",
    document.getFooters?.() || "",
    document.getAnnotations?.() || "",
    document.getTextboxes?.() || "",
  ];
  return normalizeExtractedText(sections.filter(Boolean).join("\n\n"));
}

function resolveUploadPathFromPublicUrl(url: string): string {
  const base = config.publicBaseUrl.replace(/\/$/, "");
  if (!url.startsWith(`${base}/uploads/`)) {
    throw new Error("Asset URL is not under uploads");
  }
  const rel = url.slice(`${base}/uploads/`.length);
  return path.join(process.cwd(), "uploads", rel);
}

export async function extractAssetText(url: string, mimeType: string): Promise<AssetExtractResult> {
  try {
    const localPath = resolveUploadPathFromPublicUrl(url);
    if (mimeType === "text/plain") {
      const buf = await fs.readFile(localPath);
      const text = normalizeExtractedText(buf.toString("utf-8"));
      if (!text) {
        return {
          status: "failed",
          parser: "plain_text",
          reason: "File is empty",
        };
      }
      return {
        status: "parsed",
        parser: "plain_text",
        text,
      };
    }
    if (mimeType === "application/pdf") {
      const pdf = await extractPdfText(localPath);
      const text = pdf.text;
      if (!text) {
        return {
          status: "failed",
          parser: "pdf_js_extract",
          reason: "PDF has no extractable text (OCR may be required)",
        };
      }
      return {
        status: "parsed",
        parser: "pdf_js_extract",
        text,
        pageCount: pdf.pageCount,
      };
    }
    if (
      mimeType === "application/msword" ||
      mimeType ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      const text = await extractWordText(localPath);
      if (!text) {
        return {
          status: "failed",
          parser: "word_extractor",
          reason: "Word document has no extractable text",
        };
      }
      return {
        status: "parsed",
        parser: "word_extractor",
        text,
      };
    }
    if (/^image\//.test(mimeType)) {
      return {
        status: "unsupported",
        parser: "ocr_pending",
        reason: "OCR extraction is not implemented yet",
      };
    }
    return {
      status: "unsupported",
      parser: "none",
      reason: `Unsupported mime type: ${mimeType}`,
    };
  } catch (e) {
    return {
      status: "failed",
      parser: "none",
      reason: e instanceof Error ? e.message : "Asset extraction failed",
    };
  }
}
