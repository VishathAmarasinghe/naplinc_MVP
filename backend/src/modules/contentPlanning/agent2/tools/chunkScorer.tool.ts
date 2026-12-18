import type { ChunkScorerInput, ChunkScorerOutput } from "../contracts";
import type { Agent2Deps } from "../deps";
import { cosineSimilarity, cosineToSimilarity01 } from "../lib/vectorMath";

const STOP = new Set(
  "the a an and or but in on at to for of with by from as is was are were be been being it this that these those not".split(/\s+/)
);

const INTENT_EMBED_MAX_CHARS = 8000;
const CHUNK_EMBED_MAX_CHARS = 8000;

function buildIntentQuery(input: ChunkScorerInput): string {
  const q = [
    input.user_context.topic,
    input.user_context.goal,
    input.user_context.audience,
    input.user_context.query,
  ]
    .map((x) => String(x || "").trim())
    .filter(Boolean)
    .join(" ")
    .trim();
  return q || "content";
}

function truncateEmbed(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max);
}

function keywordOverlap(chunk: string, q: string): number {
  const terms = q.toLowerCase().split(/\s+/).filter((t) => t.length > 2 && !STOP.has(t));
  if (!terms.length) return 0;
  const low = chunk.toLowerCase();
  let hits = 0;
  for (const t of terms) if (low.includes(t)) hits += 1;
  return hits / terms.length;
}

function density(chunk: string): number {
  const words = chunk.toLowerCase().match(/[a-z0-9]{2,}/g) || [];
  if (!words.length) return 0;
  const uniq = new Set(words.filter((w) => !STOP.has(w)));
  return uniq.size / Math.max(1, words.length);
}

function sectionBoost(sectionId: string): number {
  return sectionId !== "s0" ? 0.05 : 0;
}

/**
 * Architecture-aligned composite score (embedding similarity + information density + section signal).
 * Weights mirror prior heuristic blend: semantic signal replaces keyword overlap as primary signal.
 */
function compositeScore(embeddingSim: number, den: number, sec: number): number {
  return Math.min(1, embeddingSim * 0.55 + den * 0.4 + sec);
}

function heuristicComposite(kw: number, den: number, sec: number): number {
  return Math.min(1, kw * 0.55 + den * 0.4 + sec);
}

function rankAndSelect(
  scores: ChunkScorerOutput["scores"],
  topPercent: number,
  selection_reason: string
): ChunkScorerOutput {
  const sorted = [...scores].sort((a, b) => b.score - a.score);
  const n = Math.max(1, Math.ceil(sorted.length * topPercent));
  const selected_chunk_ids = sorted.slice(0, n).map((s) => s.chunk_id);
  return {
    scores,
    selected_chunk_ids,
    selection_reason,
  };
}

function scoreHeuristicOnly(input: ChunkScorerInput, topPercent: number, reasonSuffix = ""): ChunkScorerOutput {
  const q = buildIntentQuery(input);
  const scores = input.chunks.map((ch) => {
    const kw = keywordOverlap(ch.text, q);
    const den = density(ch.text);
    const sec = sectionBoost(ch.section_id);
    return {
      chunk_id: ch.chunk_id,
      score: heuristicComposite(kw, den, sec),
      signals: { keyword_overlap: kw, density: den, section_boost: sec },
    };
  });
  const base = `topPercent=${topPercent};mode=heuristic_only`;
  return rankAndSelect(scores, topPercent, reasonSuffix ? `${base};${reasonSuffix}` : base);
}

async function scoreEmbeddingIntent(
  input: ChunkScorerInput,
  deps: Pick<Agent2Deps, "embedTexts">,
  topPercent: number,
  batchSize: number
): Promise<ChunkScorerOutput> {
  const intentText = truncateEmbed(buildIntentQuery(input), INTENT_EMBED_MAX_CHARS);
  const queryVecs = await deps.embedTexts([intentText]);
  const qVec = queryVecs[0];
  if (!qVec?.length) {
    const fb = scoreHeuristicOnly(input, topPercent, "embedding_query_empty_fallback");
    return {
      ...fb,
      selection_reason: `${fb.selection_reason};intent_embed_failed`,
    };
  }

  const chunks = input.chunks;
  const qJoin = buildIntentQuery(input);
  const embeddings: number[][] = [];

  for (let i = 0; i < chunks.length; i += batchSize) {
    const slice = chunks.slice(i, i + batchSize);
    const texts = slice.map((ch) => truncateEmbed(ch.text, CHUNK_EMBED_MAX_CHARS));
    const vecs = await deps.embedTexts(texts);
    for (let j = 0; j < slice.length; j += 1) {
      embeddings.push(vecs[j] ?? []);
    }
  }

  const scores: ChunkScorerOutput["scores"] = chunks.map((ch, i) => {
    const chunkVec = embeddings[i];
    const rawCos =
      chunkVec?.length && qVec.length ? cosineSimilarity(qVec, chunkVec) : 0;
    const embSim = cosineToSimilarity01(rawCos);
    const kw = keywordOverlap(ch.text, qJoin);
    const den = density(ch.text);
    const sec = sectionBoost(ch.section_id);
    const score = compositeScore(embSim, den, sec);
    return {
      chunk_id: ch.chunk_id,
      score,
      signals: {
        embedding_similarity: embSim,
        keyword_overlap: kw,
        density: den,
        section_boost: sec,
      },
    };
  });

  return rankAndSelect(
    scores,
    topPercent,
    `topPercent=${topPercent};mode=embedding_intent;intent=${intentText.slice(0, 80)}`
  );
}

/**
 * Chunk ranking for selective summarization (architecture Step 4).
 * Pass `deps` from `createDefaultAgent2Deps()` to use **OpenAI embeddings** vs pooled user intent (topic/goal/audience/query).
 * Omit `deps` or set `options.mode: "heuristic_only"` for keyword-only scoring (CI / offline).
 */
export async function executeChunkScorer(
  input: ChunkScorerInput,
  deps?: Pick<Agent2Deps, "embedTexts">
): Promise<ChunkScorerOutput> {
  const topPercent = Math.min(0.95, Math.max(0.05, input.options?.topPercent ?? 0.35));
  const explicit = input.options?.mode;
  const defaultMode: "embedding_intent" | "heuristic_only" = deps?.embedTexts
    ? "embedding_intent"
    : "heuristic_only";
  const mode = explicit ?? defaultMode;

  if (mode === "heuristic_only" || !deps?.embedTexts) {
    return scoreHeuristicOnly(input, topPercent);
  }

  const batch = Math.max(1, Math.min(64, input.options?.embed_batch_size ?? 32));

  try {
    return await scoreEmbeddingIntent(input, deps, topPercent, batch);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const fb = scoreHeuristicOnly(input, topPercent, `embed_error=${msg.slice(0, 120)}`);
    return {
      ...fb,
      selection_reason: `${fb.selection_reason};embedding_fallback=heuristic`,
    };
  }
}
