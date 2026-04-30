import fs from "fs/promises";
import path from "path";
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
  reason?: string;
};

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
      const text = buf.toString("utf-8").trim();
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
        text: text.slice(0, 200000),
      };
    }
    if (mimeType === "application/pdf") {
      return {
        status: "unsupported",
        parser: "pdf_parser_pending",
        reason: "PDF extraction is not implemented yet",
      };
    }
    if (
      mimeType === "application/msword" ||
      mimeType ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      return {
        status: "unsupported",
        parser: "doc_parser_pending",
        reason: "DOC/DOCX extraction is not implemented yet",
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
