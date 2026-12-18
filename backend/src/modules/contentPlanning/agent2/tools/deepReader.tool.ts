import type { DeepReaderInput, DeepReaderOutput } from "../contracts";
import type { Agent2Deps } from "../deps";

function getSectionId(meta: unknown): string | null {
  if (!meta || typeof meta !== "object") return null;
  const m = meta as Record<string, unknown>;
  if (typeof m.section_id === "string") return m.section_id;
  if (typeof m.sectionId === "string") return m.sectionId;
  return null;
}

/**
 * Full section text from ordered chunks (spec §3.11).
 */
export async function executeDeepReader(
  input: DeepReaderInput,
  deps: Pick<Agent2Deps, "prisma">
): Promise<DeepReaderOutput> {
  const maxChars = input.options?.max_chars ?? 12000;
  const appendSum = input.options?.append_chunk_summaries ?? true;

  const chunks = await deps.prisma.planKnowledgeChunk.findMany({
    where: {
      workspaceId: input.workspace_id,
      planId: input.plan_id,
      documentId: input.document_id,
    },
    orderBy: [{ chunkIndex: "asc" }],
    include: appendSum
      ? {
          summaries: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { summary: true, keyPointsJson: true },
          },
        }
      : undefined,
  });

  if (!chunks.length) {
    return {
      success: false,
      document_id: input.document_id,
      code: "NO_CHUNKS",
      message: "No chunks for document",
    };
  }

  let selected = chunks;
  if (input.selector.type === "section_id") {
    const sid = input.selector.section_id;
    selected = chunks.filter((c) => getSectionId(c.metadataJson) === sid);
    if (!selected.length) {
      return {
        success: false,
        document_id: input.document_id,
        code: "SECTION_NOT_FOUND",
        message: `No chunks tagged section_id=${sid}`,
      };
    }
  } else {
    const sub = input.selector.substring;
    const ci = input.selector.case_insensitive !== false;
    selected = chunks.filter((c) => {
      const meta = c.metadataJson as Record<string, unknown> | null;
      const title = typeof meta?.section_title === "string" ? meta.section_title : "";
      const hay = ci ? title.toLowerCase() : title;
      const needle = ci ? sub.toLowerCase() : sub;
      return hay.includes(needle);
    });
    if (selected.length > 1) {
      return {
        success: false,
        document_id: input.document_id,
        code: "AMBIGUOUS_TITLE_MATCH",
        message: "Multiple sections matched title filter",
        partial: { match_count: selected.length },
      };
    }
    if (!selected.length) {
      return {
        success: false,
        document_id: input.document_id,
        code: "SECTION_NOT_FOUND",
        message: "No section title match",
      };
    }
  }

  const text = selected.map((c) => c.text).join("\n\n");
  const truncated = text.length > maxChars;
  const body = truncated ? text.slice(0, maxChars) : text;

  const chunk_summaries = appendSum
    ? selected.map((c) => {
        const s = (c as any).summaries?.[0];
        const kp = s?.keyPointsJson;
        const key_points = Array.isArray(kp) ? kp.map(String) : [];
        return {
          chunk_id: c.id,
          summary: s ? String(s.summary || "") : "",
          key_points,
        };
      })
    : [];

  return {
    success: true,
    document_id: input.document_id,
    section_id:
      input.selector.type === "section_id" ? input.selector.section_id : getSectionId(selected[0]?.metadataJson),
    section_title:
      typeof (selected[0]?.metadataJson as any)?.section_title === "string"
        ? String((selected[0]?.metadataJson as any).section_title)
        : null,
    text: body,
    char_count: body.length,
    chunk_ids_ordered: selected.map((c) => c.id),
    chunk_summaries,
  };
}
