import type { SectionAggregatorInput, SectionAggregatorOutput } from "../contracts";
import type { Agent2Deps } from "../deps";
import { agent2SummaryModel, parseModelJson } from "../llm";
import { AGENT2_SECTION_AGGREGATOR_SYSTEM } from "../prompts";

/**
 * LLM: merge chunk summaries into section understanding (spec §3.6).
 */
export async function executeSectionAggregator(
  input: SectionAggregatorInput,
  deps: Pick<Agent2Deps, "llm">
): Promise<SectionAggregatorOutput> {
  const sys = AGENT2_SECTION_AGGREGATOR_SYSTEM;
  const user = JSON.stringify({
    section_id: input.section_id,
    section_title: input.section_title,
    chunk_summaries: input.chunk_summaries,
  }).slice(0, 14000);

  const res = await deps.llm.completeChat({
    model: agent2SummaryModel(),
    temperature: 0.35,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: sys },
      { role: "user", content: user },
    ],
  });

  const p = parseModelJson(res.content) as {
    title?: string;
    summary?: string;
    insights?: string[];
    importance?: number;
  };

  return {
    section_id: input.section_id,
    title: String(p.title || input.section_title || "").trim() || "Section",
    summary: String(p.summary || "").trim(),
    insights: Array.isArray(p.insights) ? p.insights.map(String) : [],
    importance: typeof p.importance === "number" ? Math.min(1, Math.max(0, p.importance)) : 0.5,
  };
}
