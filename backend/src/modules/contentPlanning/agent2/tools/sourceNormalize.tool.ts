import type { SourceNormalizeInput, SourceNormalizeOutput, NormalizedSource } from "../contracts";

function isYouTubeUrl(url: string): boolean {
  const u = url.toLowerCase();
  return u.includes("youtube.com/watch") || u.includes("youtu.be/");
}

/**
 * Map intake envelope to normalized sources (one file per spec §3.0).
 */
export function executeSourceNormalize(input: SourceNormalizeInput): SourceNormalizeOutput {
  const errors: SourceNormalizeOutput["errors"] = [];
  const sources: NormalizedSource[] = [];
  const notes = String(input.notes || "").trim();
  if (notes.length > 0) {
    sources.push({
      client_ref: "notes:primary",
      source_type: "notes",
      locator: { kind: "inline_text", text: notes },
    });
  }
  (input.urls || []).forEach((raw, i) => {
    const url = String(raw || "").trim();
    if (!url) {
      errors.push({ client_ref: `url:${i}`, code: "EMPTY_URL", message: "Skipped empty URL" });
      return;
    }
    try {
      // Validate URL shape
      new URL(url);
    } catch {
      errors.push({ client_ref: `url:${i}`, code: "INVALID_URL", message: url });
      return;
    }
    sources.push({
      client_ref: `url:${i}:${url.slice(0, 48)}`,
      source_type: isYouTubeUrl(url) ? "youtube" : "url",
      locator: { kind: "url", url },
    });
  });
  (input.uploadedFileIds || []).forEach((id, i) => {
    const fileId = String(id || "").trim();
    if (!fileId) {
      errors.push({ client_ref: `file:${i}`, code: "EMPTY_ID", message: "Skipped empty upload id" });
      return;
    }
    sources.push({
      client_ref: `file:${fileId}`,
      source_type: "plain_text",
      locator: { kind: "stored_file", fileId },
    });
  });
  return { sources, errors };
}
