const DIM = 256;

/** A deterministic bag-of-words embedding for tests and fake runs: equal texts give cosine 1, unrelated words ~0. */
export async function bagOfWordsEmbed(texts: string[]): Promise<number[][]> {
  return texts.map((t) => {
    const v = new Array<number>(DIM).fill(0);
    for (const w of t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 2)) {
      let h = 2166136261;
      for (const ch of w) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0;
      v[h % DIM]! += 1;
    }
    const n = Math.hypot(...v) || 1;
    return v.map((x) => x / n);
  });
}
