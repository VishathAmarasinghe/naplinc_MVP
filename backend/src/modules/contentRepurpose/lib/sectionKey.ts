/** Stable section key from Docling chunk metadata or chunk index fallback. */

export function headingPathFromMetadata(metadata: unknown): string[] {
  if (!metadata || typeof metadata !== "object") return [];
  const m = metadata as Record<string, unknown>;
  const headings = m.headings;
  if (!Array.isArray(headings)) return [];
  return headings.map((h) => String(h).trim()).filter(Boolean);
}

export function sectionKeyFromMetadata(metadata: unknown, chunkIndex: number): string {
  const path = headingPathFromMetadata(metadata);
  if (path.length) return path.join(" > ");
  return `s${chunkIndex}`;
}

export function sectionTitleFromMetadata(metadata: unknown): string | null {
  const path = headingPathFromMetadata(metadata);
  if (!path.length) return null;
  return path[path.length - 1] ?? null;
}
