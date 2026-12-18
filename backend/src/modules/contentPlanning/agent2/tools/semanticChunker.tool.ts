import type { SemanticChunkerInput, SemanticChunkerOutput, SemanticChunk } from "../contracts";

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function sliceBySections(text: string, sections: SemanticChunkerInput["sections"]): { sid: string; slice: string; start: number }[] {
  const out: { sid: string; slice: string; start: number }[] = [];
  for (const sec of sections) {
    const slice = text.slice(sec.start_char, sec.end_char).trim();
    if (slice.length > 0) out.push({ sid: sec.section_id, slice, start: sec.start_char });
  }
  return out.length ? out : [{ sid: "s0", slice: text, start: 0 }];
}

function splitParagraphWindow(body: string, targetChars: number, overlapChars: number): string[] {
  const normalized = body.replace(/\r/g, "").trim();
  if (!normalized) return [];
  const parts: string[] = [];
  let i = 0;
  while (i < normalized.length) {
    const end = Math.min(i + targetChars, normalized.length);
    let slice = normalized.slice(i, end);
    if (end < normalized.length) {
      const cut = slice.lastIndexOf("\n\n");
      if (cut > targetChars * 0.4) slice = slice.slice(0, cut).trim();
    }
    if (slice.trim()) parts.push(slice.trim());
    if (end >= normalized.length) break;
    i = Math.max(0, end - overlapChars);
  }
  return parts;
}

/**
 * Semantic-ish chunking within sections (spec §3.3).
 */
export function executeSemanticChunker(input: SemanticChunkerInput): SemanticChunkerOutput {
  const text = input.text;
  const targetMin = input.options?.targetTokensMin ?? 200;
  const targetMax = input.options?.targetTokensMax ?? 800;
  const overlap = input.options?.overlapChars ?? 0;
  const targetChars = Math.min(3200, Math.max(400, targetMax * 4));

  const sections = sliceBySections(text, input.sections);
  const chunks: SemanticChunk[] = [];
  let idx = 0;

  for (const sec of sections) {
    const windows = splitParagraphWindow(sec.slice, targetChars, overlap);
    const pieces = windows.length ? windows : [sec.slice.trim()].filter(Boolean);
    for (const piece of pieces) {
      const relStart = text.indexOf(piece, sec.start);
      const start_char = relStart >= 0 ? relStart : sec.start;
      const end_char = start_char + piece.length;
      chunks.push({
        chunk_id: `c${idx++}`,
        section_id: sec.sid,
        text: piece,
        start_char,
        end_char,
        approx_tokens: estimateTokens(piece),
      });
    }
  }

  return { chunks };
}
