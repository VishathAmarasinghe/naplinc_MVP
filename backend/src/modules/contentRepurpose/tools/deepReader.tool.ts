import type { RepurposeDeepReaderInput, RepurposeDeepReaderOutput } from "../contracts";
import type { RepurposeDeps } from "../deps";
import { headingPathFromMetadata, sectionTitleFromMetadata } from "../lib/sectionKey";

function parseSummaryJson(raw: unknown): { summary: string; key_points: string[] } {
  if (!raw || typeof raw !== "object") return { summary: "", key_points: [] };
  const o = raw as { summary?: string; key_points?: unknown };
  const key_points = Array.isArray(o.key_points) ? o.key_points.map(String) : [];
  return { summary: String(o.summary || ""), key_points };
}

/**
 * Load contiguous section text from ordered chunks (bounded).
 */
export async function executeRepurposeDeepReader(
  input: RepurposeDeepReaderInput,
  deps: Pick<RepurposeDeps, "prisma">
): Promise<RepurposeDeepReaderOutput> {
  const maxChars = input.options?.max_chars ?? 12_000;
  const appendSum = input.options?.append_chunk_summaries !== false;

  const chunks = await deps.prisma.contentRepurposeChunk.findMany({
    where: {
      workspaceId: input.workspace_id,
      sessionId: input.session_id,
      fileId: input.file_id,
    },
    orderBy: { chunkIndex: "asc" },
    select: {
      id: true,
      chunkIndex: true,
      text: true,
      contextualizedText: true,
      sectionKey: true,
      metadataJson: true,
      summaryJson: true,
    },
  });

  if (!chunks.length) {
    return {
      success: false,
      file_id: input.file_id,
      code: "NO_CHUNKS",
      message: "No chunks for file",
    };
  }

  let selected = chunks;

  if (input.selector.type === "section_key") {
    const key = input.selector.section_key;
    selected = chunks.filter((c) => c.sectionKey === key);
    if (!selected.length) {
      return {
        success: false,
        file_id: input.file_id,
        code: "SECTION_NOT_FOUND",
        message: `No chunks for section_key=${key}`,
      };
    }
  } else {
    const sub = input.selector.substring;
    const ci = input.selector.case_insensitive !== false;
    selected = chunks.filter((c) => {
      const path = headingPathFromMetadata(c.metadataJson);
      const title = path.length ? path.join(" > ") : sectionTitleFromMetadata(c.metadataJson) || "";
      const hay = ci ? title.toLowerCase() : title;
      const needle = ci ? sub.toLowerCase() : sub;
      return hay.includes(needle);
    });
    if (selected.length > 1) {
      return {
        success: false,
        file_id: input.file_id,
        code: "AMBIGUOUS_TITLE_MATCH",
        message: "Multiple sections matched title filter",
        partial: { match_count: selected.length },
      };
    }
    if (!selected.length) {
      return {
        success: false,
        file_id: input.file_id,
        code: "SECTION_NOT_FOUND",
        message: "No section title match",
      };
    }
  }

  const text = selected.map((c) => c.contextualizedText || c.text).join("\n\n");
  const truncated = text.length > maxChars;
  const body = truncated ? text.slice(0, maxChars) : text;

  const chunk_summaries = appendSum
    ? selected.map((c) => {
        const s = parseSummaryJson(c.summaryJson);
        return { chunk_id: c.id, summary: s.summary, key_points: s.key_points };
      })
    : [];

  const first = selected[0]!;
  const path = headingPathFromMetadata(first.metadataJson);

  return {
    success: true,
    file_id: input.file_id,
    section_key:
      input.selector.type === "section_key" ? input.selector.section_key : first.sectionKey,
    section_title: path.length ? path.join(" > ") : sectionTitleFromMetadata(first.metadataJson),
    text: body,
    char_count: body.length,
    chunk_ids_ordered: selected.map((c) => c.id),
    chunk_summaries,
  };
}
