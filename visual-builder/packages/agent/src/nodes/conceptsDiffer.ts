import type { Concept } from '@vb/schema';

export const CONCEPT_SIMILARITY_MAX = 0.88;

export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * (b[i] ?? 0);
    na += a[i]! ** 2;
    nb += (b[i] ?? 0) ** 2;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** Concepts must use different strategies, and no two may read alike (cosine of idea + visual below 0.88). */
export async function conceptsDiffer(concepts: Concept[], embed: (t: string[]) => Promise<number[][]>): Promise<{ ok: boolean; reason: string | null }> {
  if (new Set(concepts.map((c) => c.strategy)).size !== concepts.length) return { ok: false, reason: 'strategies must differ' };
  const vectors = await embed(concepts.map((c) => `${c.idea} ${c.visual}`));
  for (let i = 0; i < concepts.length; i++) {
    for (let j = i + 1; j < concepts.length; j++) {
      const sim = cosine(vectors[i]!, vectors[j]!);
      if (sim >= CONCEPT_SIMILARITY_MAX) {
        return { ok: false, reason: `concepts ${concepts[i]!.id} and ${concepts[j]!.id} are too similar (${sim.toFixed(2)}); make ${concepts[j]!.id} a different idea` };
      }
    }
  }
  return { ok: true, reason: null };
}
