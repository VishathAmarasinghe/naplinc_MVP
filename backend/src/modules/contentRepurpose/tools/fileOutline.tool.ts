import type { FileOutlineInput, FileOutlineOutput } from "../contracts";
import type { RepurposeDeps } from "../deps";
import { headingPathFromMetadata, sectionKeyFromMetadata } from "../lib/sectionKey";

type SectionAcc = {
  headingPath: string[];
  sectionKey: string;
  chunkIndexFrom: number;
  chunkIndexTo: number;
};

/**
 * Build and persist a table-of-contents outline from stored chunks (no LLM).
 */
export async function executeFileOutline(
  input: FileOutlineInput,
  deps: Pick<RepurposeDeps, "prisma">
): Promise<FileOutlineOutput> {
  const file = await deps.prisma.contentRepurposeFile.findFirst({
    where: {
      id: input.file_id,
      sessionId: input.session_id,
      workspaceId: input.workspace_id,
    },
    select: { id: true, filename: true, outlineJson: true },
  });

  if (!file) {
    return {
      success: false,
      file_id: input.file_id,
      filename: "",
      sections: [],
      chunk_total: 0,
    };
  }

  if (!input.options?.rebuild && file.outlineJson) {
    const cached = file.outlineJson as FileOutlineOutput;
    if (cached.sections?.length) {
      return { ...cached, success: true, file_id: file.id, filename: file.filename };
    }
  }

  const chunks = await deps.prisma.contentRepurposeChunk.findMany({
    where: { fileId: input.file_id, sessionId: input.session_id },
    orderBy: { chunkIndex: "asc" },
    select: { chunkIndex: true, metadataJson: true, sectionKey: true },
  });

  const sections: SectionAcc[] = [];
  for (const ch of chunks) {
    const headingPath = headingPathFromMetadata(ch.metadataJson);
    const key = ch.sectionKey ?? sectionKeyFromMetadata(ch.metadataJson, ch.chunkIndex);
    const last = sections[sections.length - 1];
    if (last && last.sectionKey === key) {
      last.chunkIndexTo = ch.chunkIndex;
    } else {
      sections.push({
        headingPath,
        sectionKey: key,
        chunkIndexFrom: ch.chunkIndex,
        chunkIndexTo: ch.chunkIndex,
      });
    }
  }

  const output: FileOutlineOutput = {
    success: true,
    file_id: file.id,
    filename: file.filename,
    sections: sections.map((s) => ({
      heading_path: s.headingPath,
      section_key: s.sectionKey,
      chunk_index_from: s.chunkIndexFrom,
      chunk_index_to: s.chunkIndexTo,
      chunk_count: s.chunkIndexTo - s.chunkIndexFrom + 1,
    })),
    chunk_total: chunks.length,
  };

  await deps.prisma.contentRepurposeFile.update({
    where: { id: file.id },
    data: { outlineJson: output as object },
  });

  return output;
}
