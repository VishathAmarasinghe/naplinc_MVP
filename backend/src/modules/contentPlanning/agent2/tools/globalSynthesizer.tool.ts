import type { GlobalSynthesizerInput, GlobalSynthesizerOutput } from "../contracts";
import type { Agent2Deps } from "../deps";
import { agent2LargeModel, parseModelJson } from "../llm";
import { AGENT2_GLOBAL_SYNTHESIZER_SYSTEM } from "../prompts";

/**
 * LLM: document-level model for downstream strategy (spec §3.7).
 */
export async function executeGlobalSynthesizer(
  input: GlobalSynthesizerInput,
  deps: Pick<Agent2Deps, "llm">
): Promise<GlobalSynthesizerOutput> {
  const sys = AGENT2_GLOBAL_SYNTHESIZER_SYSTEM;

  const res = await deps.llm.completeChat({
    model: agent2LargeModel(),
    temperature: 0.35,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: sys },
      {
        role: "user",
        content: `doc_ref: ${input.doc_client_ref}\n${JSON.stringify(input.section_models).slice(0, 14000)}`,
      },
    ],
  });

  const p = parseModelJson(res.content) as {
    global_summary?: string;
    themes?: string[];
    sections?: { title?: string; summary?: string; importance?: number }[];
    strategic_signals?: string[];
    content_value?: string;
  };

  const cv =
    p.content_value === "low" || p.content_value === "medium" || p.content_value === "high"
      ? p.content_value
      : "medium";

  return {
    doc_id: input.doc_client_ref,
    global_summary: String(p.global_summary || "").trim(),
    themes: Array.isArray(p.themes) ? p.themes.map(String) : [],
    sections: Array.isArray(p.sections)
      ? p.sections.map((s) => ({
          title: String(s.title || ""),
          summary: String(s.summary || ""),
          importance:
            typeof s.importance === "number" ? Math.min(1, Math.max(0, s.importance)) : 0.5,
        }))
      : [],
    strategic_signals: Array.isArray(p.strategic_signals) ? p.strategic_signals.map(String) : [],
    content_value: cv,
  };
}
