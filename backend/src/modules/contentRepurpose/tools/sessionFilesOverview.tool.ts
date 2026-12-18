import type { SessionFilesOverviewInput, SessionFilesOverviewOutput } from "../contracts";
import type { RepurposeDeps } from "../deps";
import type { FileUnderstanding } from "../contentRepurpose.types";
import { normalizeUnderstandingPoints } from "../intelligence/understandingPoints";

function parseFileModel(raw: unknown): Partial<FileUnderstanding> {
  if (!raw || typeof raw !== "object") return {};
  const o = raw as Record<string, unknown>;
  const cv = o.contentValue;
  const contentValue =
    cv === "low" || cv === "medium" || cv === "high" ? cv : undefined;
  return {
    summary: typeof o.summary === "string" ? o.summary : "",
    themes: normalizeUnderstandingPoints(o.themes),
    contentValue,
  };
}

/**
 * Catalog session files with persisted document models and chunk stats.
 */
export async function executeSessionFilesOverview(
  input: SessionFilesOverviewInput,
  deps: Pick<RepurposeDeps, "prisma">
): Promise<SessionFilesOverviewOutput> {
  const max = input.options?.max_files ?? 20;
  const files = await deps.prisma.contentRepurposeFile.findMany({
    where: { sessionId: input.session_id, workspaceId: input.workspace_id },
    orderBy: { sortOrder: "asc" },
    take: max + 1,
    select: {
      id: true,
      filename: true,
      parseStatus: true,
      documentModelJson: true,
      outlineJson: true,
    },
  });

  const truncated = files.length > max;
  const slice = files.slice(0, max);
  const out: SessionFilesOverviewOutput["files"] = [];

  for (const f of slice) {
    const chunkCount = await deps.prisma.contentRepurposeChunk.count({
      where: { fileId: f.id },
    });
    const model = parseFileModel(f.documentModelJson);
    const outline = f.outlineJson as { sections?: { heading_path?: string[] }[] } | null;
    const section_headings =
      outline?.sections
        ?.map((s) => (s.heading_path?.length ? s.heading_path.join(" > ") : ""))
        .filter(Boolean) ?? [];

    out.push({
      file_id: f.id,
      filename: f.filename,
      parse_status: f.parseStatus,
      chunk_total: chunkCount,
      summary: model.summary ?? "",
      themes: (model.themes ?? []).map((t) => t.topic),
      content_value: model.contentValue ?? null,
      section_headings,
    });
  }

  return { files: out, truncated };
}
