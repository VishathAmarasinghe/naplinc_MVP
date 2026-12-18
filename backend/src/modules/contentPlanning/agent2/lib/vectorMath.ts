/**
 * Vector helpers for Agent2 retrieval (Json-stored embeddings; pgvector can replace later).
 */
export function asNumberArray(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const nums = value.filter((x) => typeof x === "number") as number[];
  return nums.length ? nums : null;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    dot += av * bv;
    magA += av * av;
    magB += bv * bv;
  }
  if (!magA || !magB) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

/** Map cosine [-1, 1] to [0, 1] for blending with density / boosts. */
export function cosineToSimilarity01(cos: number): number {
  if (!Number.isFinite(cos)) return 0;
  return Math.max(0, Math.min(1, (cos + 1) / 2));
}
