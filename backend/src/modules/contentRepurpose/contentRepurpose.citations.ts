import type { PrismaClient } from "@prisma/client";

const CHUNK_ID_PATTERN =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

export type RepurposeCitationSource = {
  fileId: string;
  filename: string;
  chunkIds: string[];
};

export type RepurposeCitationsPayload = {
  sources: RepurposeCitationSource[];
};

export function extractChunkIdsFromText(text: string): string[] {
  const matches = text.match(CHUNK_ID_PATTERN) ?? [];
  return [...new Set(matches.map((id) => id.toLowerCase()))];
}

export async function resolveCitationSources(params: {
  prisma: PrismaClient;
  sessionId: string;
  chunkIds: string[];
}): Promise<RepurposeCitationSource[]> {
  const uniqueIds = [...new Set(params.chunkIds.filter(Boolean))];
  if (!uniqueIds.length) return [];

  const rows = await params.prisma.contentRepurposeChunk.findMany({
    where: {
      sessionId: params.sessionId,
      id: { in: uniqueIds },
    },
    include: {
      file: { select: { id: true, filename: true } },
    },
  });

  const byFile = new Map<string, RepurposeCitationSource>();
  for (const row of rows) {
    const fileId = row.fileId;
    const filename = row.file?.filename?.trim() || "Uploaded document";
    const existing = byFile.get(fileId);
    if (existing) {
      if (!existing.chunkIds.includes(row.id)) {
        existing.chunkIds.push(row.id);
      }
    } else {
      byFile.set(fileId, { fileId, filename, chunkIds: [row.id] });
    }
  }

  return [...byFile.values()].sort((a, b) => a.filename.localeCompare(b.filename));
}

export function parseCitationsJson(json: unknown): RepurposeCitationsPayload | null {
  if (!json || typeof json !== "object") return null;
  const o = json as Record<string, unknown>;

  if (Array.isArray(o.sources)) {
    const sources: RepurposeCitationSource[] = [];
    for (const item of o.sources) {
      if (!item || typeof item !== "object") continue;
      const s = item as Record<string, unknown>;
      const fileId = typeof s.fileId === "string" ? s.fileId : "";
      const filename = typeof s.filename === "string" ? s.filename.trim() : "";
      if (!fileId || !filename) continue;
      const chunkIds = Array.isArray(s.chunkIds)
        ? s.chunkIds.map((x) => String(x)).filter(Boolean)
        : [];
      sources.push({ fileId, filename, chunkIds });
    }
    if (sources.length) return { sources };
  }

  const legacyIds = Array.isArray(o.chunk_ids)
    ? o.chunk_ids.map((x) => String(x)).filter(Boolean)
    : [];
  if (legacyIds.length) {
    return { sources: legacyIds.map((id) => ({ fileId: "", filename: id, chunkIds: [id] })) };
  }

  return null;
}

export function sanitizeAssistantContent(
  content: string,
  sources: RepurposeCitationSource[]
): string {
  if (!content.trim()) return content;

  const chunkToFilename = new Map<string, string>();
  for (const src of sources) {
    for (const chunkId of src.chunkIds) {
      chunkToFilename.set(chunkId.toLowerCase(), src.filename);
    }
  }

  let out = content;

  const replaceChunkRef = (chunkId: string): string => {
    const filename = chunkToFilename.get(chunkId.toLowerCase());
    return filename ? `Source: ${filename}` : "";
  };

  out = out.replace(
    /\(?\s*refer to chunk id:\s*([0-9a-f-]{36})\s*\)?/gi,
    (_m, id: string) => {
      const rep = replaceChunkRef(id);
      return rep ? `(${rep})` : "";
    }
  );

  out = out.replace(/\(?\s*chunk id:\s*([0-9a-f-]{36})\s*\)?/gi, (_m, id: string) => {
    const rep = replaceChunkRef(id);
    return rep ? `(${rep})` : "";
  });

  out = out.replace(CHUNK_ID_PATTERN, (id) => {
    const filename = chunkToFilename.get(id.toLowerCase());
    return filename ?? id;
  });

  out = out.replace(/\(\s*\)/g, "");
  out = out.replace(/\n{3,}/g, "\n\n");
  return out.trim();
}

export function toPublicSources(sources: RepurposeCitationSource[]): { title: string; fileId: string }[] {
  return sources.map((s) => ({
    title: s.filename,
    fileId: s.fileId,
  }));
}
