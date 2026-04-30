import OpenAI from "openai";
import { config } from "../../shared/config";

function getClient(): OpenAI {
  const key = config.openai.apiKey;
  if (!key) {
    throw new Error("OPENAI_NOT_CONFIGURED");
  }
  return new OpenAI({ apiKey: key });
}

export function estimateTokenCount(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function chunkTextOpenAIStyle(
  text: string,
  targetTokens: number = 800,
  overlapTokens: number = 100
): string[] {
  const normalized = text.replace(/\r/g, "").trim();
  if (!normalized) return [];
  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";
  let currentTokens = 0;
  const targetChars = targetTokens * 4;
  const overlapChars = overlapTokens * 4;

  const pushCurrent = () => {
    const out = current.trim();
    if (out) chunks.push(out);
    current = "";
    currentTokens = 0;
  };

  for (const para of paragraphs.length ? paragraphs : [normalized]) {
    const paraTokens = estimateTokenCount(para);
    if (para.length > targetChars) {
      let i = 0;
      while (i < para.length) {
        const end = Math.min(i + targetChars, para.length);
        const slice = para.slice(i, end).trim();
        if (slice) chunks.push(slice);
        if (end >= para.length) break;
        i = Math.max(0, end - overlapChars);
      }
      continue;
    }

    if (currentTokens + paraTokens > targetTokens && current) {
      const prev = current.slice(Math.max(0, current.length - overlapChars)).trim();
      pushCurrent();
      current = prev ? `${prev}\n\n${para}` : para;
      currentTokens = estimateTokenCount(current);
    } else {
      current = current ? `${current}\n\n${para}` : para;
      currentTokens = estimateTokenCount(current);
    }
  }
  if (current.trim()) pushCurrent();
  return chunks;
}

export function chunkTextSemanticAware(
  text: string,
  targetTokens: number = 800,
  overlapTokens: number = 100
): { text: string; strategy: "semantic_section" | "fallback_window" }[] {
  const normalized = text.replace(/\r/g, "").trim();
  if (!normalized) return [];

  // Prefer semantic section boundaries when heading-like lines exist.
  const headingPattern = /^(#{1,6}\s+.+|[A-Z][A-Za-z0-9\s]{2,80}:)$/gm;
  const headingMatches = [...normalized.matchAll(headingPattern)];
  if (headingMatches.length >= 2) {
    const boundaries = headingMatches
      .map((m) => m.index ?? 0)
      .filter((x, idx, arr) => idx === 0 || x > arr[idx - 1]!);
    boundaries.push(normalized.length);

    const sections: string[] = [];
    for (let i = 0; i < boundaries.length - 1; i += 1) {
      const start = boundaries[i]!;
      const end = boundaries[i + 1]!;
      const section = normalized.slice(start, end).trim();
      if (section) sections.push(section);
    }
    const semanticChunks = sections.flatMap((section) =>
      chunkTextOpenAIStyle(section, targetTokens, overlapTokens)
    );
    if (semanticChunks.length > 0) {
      return semanticChunks.map((chunk) => ({
        text: chunk,
        strategy: "semantic_section",
      }));
    }
  }

  return chunkTextOpenAIStyle(normalized, targetTokens, overlapTokens).map((chunk) => ({
    text: chunk,
    strategy: "fallback_window",
  }));
}

export async function embedTextsWithRetry(
  texts: string[],
  retries: number = 2
): Promise<number[][]> {
  const client = getClient();
  const model = config.openai.embeddingModel;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await client.embeddings.create({
        model,
        input: texts,
      });
      return res.data.map((d) => d.embedding as number[]);
    } catch (e) {
      lastError = e;
      if (attempt < retries) {
        const delayMs = 500 * (attempt + 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Embedding failed");
}
