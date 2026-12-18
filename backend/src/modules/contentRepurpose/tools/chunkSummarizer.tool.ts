import type {
  RepurposeChunkSummarizerInput,
  RepurposeChunkSummarizerOutput,
} from "../contracts";
import type { RepurposeDeps } from "../deps";
import { executeChunkSummarizer } from "../../contentPlanning/agent2/tools/chunkSummarizer.tool";

const MAX_CHUNKS_PER_CALL = 5;

/**
 * Summarize specific chunks and persist summaryJson on ContentRepurposeChunk rows.
 */
export async function executeRepurposeChunkSummarizer(
  input: RepurposeChunkSummarizerInput,
  deps: Pick<RepurposeDeps, "prisma" | "llm">
): Promise<RepurposeChunkSummarizerOutput> {
  const ids = input.chunk_ids.slice(0, MAX_CHUNKS_PER_CALL);
  const summarized: RepurposeChunkSummarizerOutput["summarized"] = [];
  const errors: RepurposeChunkSummarizerOutput["errors"] = [];

  const chunks = await deps.prisma.contentRepurposeChunk.findMany({
    where: {
      id: { in: ids },
      sessionId: input.session_id,
      workspaceId: input.workspace_id,
      fileId: input.file_id,
    },
    select: { id: true, text: true, contextualizedText: true },
  });

  const byId = new Map(chunks.map((c) => [c.id, c]));

  for (const chunkId of ids) {
    const row = byId.get(chunkId);
    if (!row) {
      errors.push({ chunk_id: chunkId, message: "Chunk not found" });
      continue;
    }
    try {
      const text = row.contextualizedText || row.text;
      const out = await executeChunkSummarizer(
        {
          chunk_id: chunkId,
          chunk_text: text,
          instructions: input.options?.focus_bullets?.length
            ? { focusBullets: input.options.focus_bullets }
            : undefined,
        },
        deps
      );
      const summaryJson = {
        summary: out.summary,
        key_points: out.key_points,
      };
      await deps.prisma.contentRepurposeChunk.update({
        where: { id: chunkId },
        data: { summaryJson: summaryJson as object },
      });
      summarized.push({
        chunk_id: chunkId,
        summary: out.summary,
        key_points: out.key_points,
      });
    } catch (e: unknown) {
      errors.push({
        chunk_id: chunkId,
        message: e instanceof Error ? e.message : "Summarize failed",
      });
    }
  }

  return { summarized, errors };
}
