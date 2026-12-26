import { config } from "../../../shared/config";
import { models } from "../../../shared/config/models";

export type DoclingConvertFileInput = {
  fileId: string;
  filename: string;
  mimeType?: string;
  storagePath: string;
};

export type DoclingConvertOptions = {
  doOcr?: boolean;
  ocrEngine?: "rapidocr" | "tesseract" | "easyocr";
  exportMarkdown?: boolean;
  exportDoclingJson?: boolean;
};

export type DoclingConvertFileResult = {
  fileId: string;
  success: boolean;
  metadata?: {
    pageCount?: number | null;
    title?: string | null;
    languageGuess?: string | null;
    parser: string;
    warnings: string[];
  };
  markdown?: string | null;
  doclingDocument?: Record<string, unknown> | null;
  charCount?: number | null;
  error?: string | null;
};

export type DoclingConvertResponse = {
  jobId: string;
  results: DoclingConvertFileResult[];
};

export type DoclingChunkOptions = {
  chunker?: "hybrid" | "hierarchical";
  tokenizer?: "default" | "openai";
  model?: string;
  maxTokens?: number;
  mergePeers?: boolean;
  repeatTableHeader?: boolean;
};

export type DoclingChunkItem = {
  chunkIndex: number;
  text: string;
  contextualizedText: string;
  tokenCount?: number | null;
  metadata?: {
    headings?: string[];
    elementTypes?: string[];
    pageNumbers?: number[];
  };
};

export type DoclingChunkResponse = {
  fileId: string;
  chunks: DoclingChunkItem[];
};

export type DoclingLiteProcessOptions = {
  maxChars?: number;
  overlap?: number;
};

export type DoclingLiteFileResult = {
  fileId: string;
  success: boolean;
  metadata?: DoclingConvertFileResult["metadata"];
  markdown?: string | null;
  chunks: DoclingChunkItem[];
  charCount?: number | null;
  error?: string | null;
};

export type DoclingLiteProcessResponse = {
  jobId: string;
  results: DoclingLiteFileResult[];
};

export class DoclingClientError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number
  ) {
    super(message);
    this.name = "DoclingClientError";
  }
}

function headers(): Record<string, string> {
  const out: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const token = config.docling.internalToken.trim();
  if (token) {
    out["X-Internal-Token"] = token;
  }
  return out;
}

async function parseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!res.ok) {
    let message = text;
    try {
      const j = JSON.parse(text) as { detail?: string; error?: string };
      message = j.detail || j.error || text;
    } catch {
      /* plain */
    }
    throw new DoclingClientError(message || `Docling request failed (${res.status})`, res.status);
  }
  return JSON.parse(text) as T;
}

export async function doclingHealthCheck(): Promise<{ status: string; doclingAvailable: boolean }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(`${config.docling.serviceUrl}/v1/health`, {
      method: "GET",
      headers: headers(),
      signal: controller.signal,
    });
    return parseJson(res);
  } finally {
    clearTimeout(timeout);
  }
}

export async function doclingConvert(params: {
  jobId: string;
  files: DoclingConvertFileInput[];
  options?: DoclingConvertOptions;
}): Promise<DoclingConvertResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.docling.requestTimeoutMs);
  try {
    const res = await fetch(`${config.docling.serviceUrl}/v1/convert`, {
      method: "POST",
      headers: headers(),
      signal: controller.signal,
      body: JSON.stringify({
        jobId: params.jobId,
        files: params.files.map((f) => ({
          fileId: f.fileId,
          filename: f.filename,
          mimeType: f.mimeType,
          storagePath: f.storagePath,
        })),
        options: {
          doOcr: params.options?.doOcr ?? false,
          ocrEngine: params.options?.ocrEngine ?? "rapidocr",
          exportMarkdown: params.options?.exportMarkdown ?? true,
          exportDoclingJson: params.options?.exportDoclingJson ?? true,
        },
      }),
    });
    return parseJson<DoclingConvertResponse>(res);
  } catch (e: unknown) {
    if (e instanceof DoclingClientError) throw e;
    if (e instanceof Error && e.name === "AbortError") {
      throw new DoclingClientError("Docling convert request timed out");
    }
    throw new DoclingClientError(e instanceof Error ? e.message : "Docling convert failed");
  } finally {
    clearTimeout(timeout);
  }
}

export type DoclingWebUrlInput = {
  fileId: string;
  url: string;
  filename?: string;
};

/** Fetch public URLs via Jina Reader (+ Playwright fallback) and chunk in the docling worker. */
export async function doclingWebProcess(params: {
  jobId: string;
  urls: DoclingWebUrlInput[];
  options?: DoclingLiteProcessOptions;
}): Promise<DoclingLiteProcessResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.docling.requestTimeoutMs);
  try {
    const res = await fetch(`${config.docling.serviceUrl}/v1/web/process`, {
      method: "POST",
      headers: headers(),
      signal: controller.signal,
      body: JSON.stringify({
        jobId: params.jobId,
        urls: params.urls.map((u) => ({
          fileId: u.fileId,
          url: u.url,
          filename: u.filename,
        })),
        options: {
          maxChars: params.options?.maxChars ?? 1800,
          overlap: params.options?.overlap ?? 200,
        },
      }),
    });
    return parseJson<DoclingLiteProcessResponse>(res);
  } catch (e: unknown) {
    if (e instanceof DoclingClientError) throw e;
    if (e instanceof Error && e.name === "AbortError") {
      throw new DoclingClientError("Web content process request timed out");
    }
    throw new DoclingClientError(e instanceof Error ? e.message : "Web content process failed");
  } finally {
    clearTimeout(timeout);
  }
}

/** Fast path: parallel extract + character chunk inside the Docling worker (no Docling engine). */
export async function doclingLiteProcess(params: {
  jobId: string;
  files: DoclingConvertFileInput[];
  options?: DoclingLiteProcessOptions;
}): Promise<DoclingLiteProcessResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.docling.requestTimeoutMs);
  try {
    const res = await fetch(`${config.docling.serviceUrl}/v1/lite/process`, {
      method: "POST",
      headers: headers(),
      signal: controller.signal,
      body: JSON.stringify({
        jobId: params.jobId,
        files: params.files.map((f) => ({
          fileId: f.fileId,
          filename: f.filename,
          mimeType: f.mimeType,
          storagePath: f.storagePath,
        })),
        options: {
          maxChars: params.options?.maxChars ?? 1800,
          overlap: params.options?.overlap ?? 200,
        },
      }),
    });
    return parseJson<DoclingLiteProcessResponse>(res);
  } catch (e: unknown) {
    if (e instanceof DoclingClientError) throw e;
    if (e instanceof Error && e.name === "AbortError") {
      throw new DoclingClientError("Docling lite process request timed out");
    }
    throw new DoclingClientError(e instanceof Error ? e.message : "Docling lite process failed");
  } finally {
    clearTimeout(timeout);
  }
}

export async function doclingChunk(params: {
  fileId: string;
  doclingDocument: Record<string, unknown>;
  options?: DoclingChunkOptions;
}): Promise<DoclingChunkResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.docling.requestTimeoutMs);
  try {
    const res = await fetch(`${config.docling.serviceUrl}/v1/chunk`, {
      method: "POST",
      headers: headers(),
      signal: controller.signal,
      body: JSON.stringify({
        fileId: params.fileId,
        doclingDocument: params.doclingDocument,
        options: {
          chunker: params.options?.chunker ?? "hybrid",
          tokenizer: params.options?.tokenizer ?? "openai",
          model: params.options?.model ?? models.tokenizer.model,
          maxTokens: params.options?.maxTokens ?? 512,
          mergePeers: params.options?.mergePeers ?? true,
          repeatTableHeader: params.options?.repeatTableHeader ?? true,
        },
      }),
    });
    return parseJson<DoclingChunkResponse>(res);
  } catch (e: unknown) {
    if (e instanceof DoclingClientError) throw e;
    if (e instanceof Error && e.name === "AbortError") {
      throw new DoclingClientError("Docling chunk request timed out");
    }
    throw new DoclingClientError(e instanceof Error ? e.message : "Docling chunk failed");
  } finally {
    clearTimeout(timeout);
  }
}
