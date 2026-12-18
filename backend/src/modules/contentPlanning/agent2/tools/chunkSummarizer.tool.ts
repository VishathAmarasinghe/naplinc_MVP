import type { ChunkSummarizerInput, ChunkSummarizerOutput } from "../contracts";
import type { Agent2Deps } from "../deps";
import { agent2SummaryModel, parseModelJson } from "../llm";
import {
  AGENT2_CHUNK_SUMMARIZER_DEFAULT_FOCUS,
  AGENT2_CHUNK_SUMMARIZER_SYSTEM,
  buildChunkSummarizerUserContent,
} from "../prompts";

/**
 * LLM: atomic chunk summary (spec §3.5).
 */
export async function executeChunkSummarizer(
  input: ChunkSummarizerInput,
  deps: Pick<Agent2Deps, "llm">
): Promise<ChunkSummarizerOutput> {
  const bullets = input.instructions?.focusBullets?.length
    ? input.instructions.focusBullets.join(", ")
    : AGENT2_CHUNK_SUMMARIZER_DEFAULT_FOCUS;
  const sys = AGENT2_CHUNK_SUMMARIZER_SYSTEM;
  const user = buildChunkSummarizerUserContent(bullets, input.chunk_text);

  const res = await deps.llm.completeChat({
    model: agent2SummaryModel(),
    temperature: 0.35,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: sys },
      { role: "user", content: user },
    ],
  });

  const parsed = parseModelJson(res.content) as { summary?: string; key_points?: string[] };
  return {
    chunk_id: input.chunk_id,
    summary: String(parsed.summary || "").trim() || res.content.slice(0, 500),
    key_points: Array.isArray(parsed.key_points) ? parsed.key_points.map(String) : [],
    model_meta: { model: res.model, finish_reason: res.finish_reason },
  };
}
