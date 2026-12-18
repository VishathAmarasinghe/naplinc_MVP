import type {
  RepurposeChunkWindowReaderInput,
  RepurposeChunkWindowReaderOutput,
} from "../contracts";
import type { RepurposeDeps } from "../deps";

/**
 * Read an inclusive chunk index window for one file (bounded stitch).
 */
export async function executeRepurposeChunkWindowReader(
  input: RepurposeChunkWindowReaderInput,
  deps: Pick<RepurposeDeps, "prisma">
): Promise<RepurposeChunkWindowReaderOutput> {
  const maxChars = input.options?.max_chars ?? 12_000;
  const from = Math.max(0, input.chunk_index_from);
  const to = Math.max(from, input.chunk_index_to);

  const chunks = await deps.prisma.contentRepurposeChunk.findMany({
    where: {
      workspaceId: input.workspace_id,
      sessionId: input.session_id,
      fileId: input.file_id,
      chunkIndex: { gte: from, lte: to },
    },
    orderBy: { chunkIndex: "asc" },
    select: { id: true, text: true, contextualizedText: true },
  });

  if (!chunks.length) {
    return {
      success: false,
      file_id: input.file_id,
      code: "NO_CHUNKS_IN_RANGE",
      message: `No chunks in index range ${from}–${to}`,
    };
  }

  const text = chunks.map((c) => c.contextualizedText || c.text).join("\n\n");
  const truncated = text.length > maxChars;
  const body = truncated ? text.slice(0, maxChars) : text;

  return {
    success: true,
    file_id: input.file_id,
    text: body,
    char_count: body.length,
    chunk_ids_ordered: chunks.map((c) => c.id),
    truncated,
  };
}
