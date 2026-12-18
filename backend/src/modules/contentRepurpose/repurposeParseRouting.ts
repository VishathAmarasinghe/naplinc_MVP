import path from "path";

export type RepurposeParseMode = "docling" | "lite" | "auto";

const LITE_EXTENSIONS = new Set([".pdf", ".docx", ".pptx", ".txt", ".md", ".rtf"]);

/**
 * Types that use the Python lite pipeline (fast extract + naive chunk).
 * Other formats remain on Docling conversion.
 */
export function isLiteParseableFile(file: { filename: string; mimeType: string | null }): boolean {
  const ext = path.extname(file.filename).toLowerCase();
  if (ext && LITE_EXTENSIONS.has(ext)) return true;

  const mime = (file.mimeType || "").toLowerCase();
  if (mime.includes("pdf")) return true;
  if (mime.includes("wordprocessingml.document")) return true;
  if (mime.includes("presentationml.presentation")) return true;
  if (mime === "text/plain") return true;
  if (mime.includes("markdown")) return true;
  if (mime.includes("rtf")) return true;

  return false;
}

export function partitionRepurposeFiles<
  T extends { filename: string; mimeType: string | null },
>(files: T[], mode: RepurposeParseMode): { liteCandidates: T[]; doclingFirst: T[] } {
  if (mode === "docling") {
    return { liteCandidates: [], doclingFirst: files };
  }

  const liteCandidates: T[] = [];
  const doclingFirst: T[] = [];
  for (const f of files) {
    if (isLiteParseableFile(f)) liteCandidates.push(f);
    else doclingFirst.push(f);
  }
  return { liteCandidates, doclingFirst };
}
