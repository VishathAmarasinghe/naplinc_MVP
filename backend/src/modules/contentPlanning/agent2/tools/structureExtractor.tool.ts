import { createHash } from "crypto";
import type { StructureExtractorInput, StructureExtractorOutput, StructureSection } from "../contracts";

function sha256hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/**
 * Heuristic section boundaries (spec §3.2).
 */
export function executeStructureExtractor(input: StructureExtractorInput): StructureExtractorOutput {
  const text = String(input.text || "");
  const maxSections = input.options?.maxSections ?? 80;

  const markers: { start: number; title: string | null; confidence: StructureSection["confidence"] }[] = [];
  const re = /^(\#{1,6}\s+[^\n]+|[A-Z][A-Z0-9 ,.&\-]{2,60}:?\s*)$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const start = m.index;
    const raw = m[1]?.trim() ?? "";
    const title = raw.replace(/^#{1,6}\s+/, "").slice(0, 240);
    markers.push({
      start,
      title: title || null,
      confidence: raw.startsWith("#") ? "high" : "medium",
    });
    if (markers.length >= maxSections + 50) break;
  }

  const sections: StructureSection[] = [];
  if (markers.length === 0) {
    sections.push({
      section_id: "s0",
      title: null,
      start_char: 0,
      end_char: text.length,
      confidence: "low",
    });
    return { sections, full_text_sha256: sha256hex(text) };
  }

  for (let i = 0; i < markers.length && sections.length < maxSections; i++) {
    const start = markers[i]!.start;
    const end = i + 1 < markers.length ? markers[i + 1]!.start : text.length;
    if (end <= start) continue;
    sections.push({
      section_id: `s${sections.length}`,
      title: markers[i]!.title,
      start_char: start,
      end_char: end,
      confidence: markers[i]!.confidence,
    });
  }

  return { sections, full_text_sha256: sha256hex(text) };
}
