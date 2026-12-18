import type { PrismaClient } from "@prisma/client";
import type { DocumentLoaderInput, DocumentLoaderOutput } from "../contracts";
import { extractAssetText, fetchLinkContentWithRetry } from "../../contentPlanning.ingestion";

const STOPWORDS = new Set(
  "the a an and or but in on at to for of with by from as is was are were be been being it this that these those".split(
    /\s+/
  )
);

function approxLanguageGuess(_text: string): string | null {
  return null;
}

function densityScore(text: string): number {
  const words = text.toLowerCase().match(/[a-z0-9]{2,}/g) || [];
  if (!words.length) return 0;
  const uniq = new Set(words.filter((w) => !STOPWORDS.has(w)));
  return uniq.size / Math.max(1, words.length);
}

/**
 * Extract plain text from one normalized source (spec §3.1).
 */
export async function executeDocumentLoader(
  input: DocumentLoaderInput,
  deps: { prisma: PrismaClient }
): Promise<DocumentLoaderOutput> {
  const client_ref = input.client_ref;
  const maxChars = input.options?.maxChars ?? 200000;
  const iso = new Date().toISOString();

  try {
    if (input.locator.kind === "inline_text") {
      const raw = String(input.locator.text || "");
      const text = raw.slice(0, maxChars);
      return {
        success: true,
        client_ref,
        text,
        metadata: {
          source_type: input.source_type,
          char_count: text.length,
          page_count: null,
          title: null,
          languageGuess: approxLanguageGuess(text),
          extracted_at_iso: iso,
        },
        warnings: text.length < raw.length ? [`truncated_to_${maxChars}_chars`] : [],
      };
    }

    if (input.locator.kind === "url") {
      const url = input.locator.url;
      const fetched = await fetchLinkContentWithRetry(url, 2);
      const text = fetched.text.slice(0, maxChars);
      return {
        success: true,
        client_ref,
        text,
        metadata: {
          source_type: input.source_type,
          char_count: text.length,
          page_count: null,
          title: fetched.title ?? null,
          languageGuess: approxLanguageGuess(text),
          extracted_at_iso: iso,
        },
        warnings: [],
      };
    }

    if (input.locator.kind === "stored_file") {
      const asset = await deps.prisma.workspaceUploadAsset.findUnique({
        where: { id: input.locator.fileId },
        select: { id: true, url: true, mimeType: true },
      });
      if (!asset) {
        return {
          success: false,
          client_ref,
          code: "ASSET_NOT_FOUND",
          message: `No upload asset for id ${input.locator.fileId}`,
          metadata: {},
        };
      }
      const extracted = await extractAssetText(asset.url, asset.mimeType);
      if (extracted.status !== "parsed" || !extracted.text) {
        return {
          success: false,
          client_ref,
          code: extracted.status === "unsupported" ? "EXTRACTION_UNSUPPORTED" : "EXTRACTION_FAILED",
          message: extracted.reason || "extract failed",
          metadata: { parser: extracted.parser },
        };
      }
      const text = extracted.text.slice(0, maxChars);
      return {
        success: true,
        client_ref,
        text,
        metadata: {
          source_type: input.source_type,
          char_count: text.length,
          page_count: extracted.pageCount ?? null,
          title: null,
          languageGuess: approxLanguageGuess(text),
          extracted_at_iso: iso,
        },
        warnings: densityScore(text) < 0.05 ? ["low_lexical_diversity"] : [],
      };
    }
  } catch (e) {
    return {
      success: false,
      client_ref,
      code: "FETCH_FAILED",
      message: e instanceof Error ? e.message : String(e),
      metadata: {},
    };
  }

  return {
    success: false,
    client_ref,
    code: "UNSUPPORTED_LOCATOR",
    message: "Locator kind not handled",
    metadata: {},
  };
}
