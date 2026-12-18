import OpenAI from "openai";
import { config } from "../../../shared/config";
import type { DocumentUnderstanding, FileUnderstanding } from "../contentRepurpose.types";
import { REPURPOSE_SESSION_MERGE_SYSTEM } from "../prompts/repurposePrompts";
import {
  dedupeUnderstandingPoints,
  normalizeUnderstandingPoints,
} from "./understandingPoints";

function deterministicMerge(files: FileUnderstanding[]): DocumentUnderstanding {
  const themes: FileUnderstanding["themes"] = [];
  const insights: FileUnderstanding["insights"] = [];
  const angles: FileUnderstanding["angles"] = [];
  for (const f of files) {
    themes.push(...f.themes);
    insights.push(...f.insights);
    angles.push(...f.angles);
  }
  const summary =
    files
      .map((f) => f.summary.trim())
      .filter(Boolean)
      .join(" ")
      .slice(0, 800) ||
    "Your documents were analyzed for LinkedIn repurposing.";

  return {
    summary,
    themes: dedupeUnderstandingPoints(themes, 6),
    insights: dedupeUnderstandingPoints(insights, 6),
    angles: dedupeUnderstandingPoints(angles, 6),
  };
}

function getOpenAI(): OpenAI | null {
  const key = config.openai.apiKey;
  if (!key) return null;
  return new OpenAI({ apiKey: key });
}

/**
 * Merge per-file models into session dashboard understandingJson.
 */
export async function mergeSessionUnderstanding(
  fileModels: FileUnderstanding[]
): Promise<DocumentUnderstanding> {
  if (!fileModels.length) {
    return {
      summary: "No document analysis available.",
      themes: [],
      insights: [],
      angles: [],
    };
  }

  const deterministic = deterministicMerge(fileModels);
  const client = getOpenAI();
  if (!client) return deterministic;

  const payload = fileModels.map((f) => ({
    filename: f.filename,
    summary: f.summary,
    themes: f.themes,
    insights: f.insights,
    angles: f.angles,
    content_value: f.contentValue,
  }));

  try {
    const res = await client.chat.completions.create({
      model: config.llm.largeModel,
      temperature: 0.35,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: REPURPOSE_SESSION_MERGE_SYSTEM },
        {
          role: "user",
          content: `Per-file models:\n${JSON.stringify(payload).slice(0, 14_000)}`,
        },
      ],
    });

    const raw = res.choices[0]?.message?.content?.trim() || "{}";
    const parsed = JSON.parse(raw) as Record<string, unknown>;

    return {
      summary: String(parsed.summary || "").trim() || deterministic.summary,
      themes: dedupeUnderstandingPoints(
        normalizeUnderstandingPoints(parsed.themes).length
          ? normalizeUnderstandingPoints(parsed.themes)
          : deterministic.themes,
        6
      ),
      insights: dedupeUnderstandingPoints(
        normalizeUnderstandingPoints(parsed.insights).length
          ? normalizeUnderstandingPoints(parsed.insights)
          : deterministic.insights,
        6
      ),
      angles: dedupeUnderstandingPoints(
        normalizeUnderstandingPoints(parsed.angles).length
          ? normalizeUnderstandingPoints(parsed.angles)
          : deterministic.angles,
        6
      ),
    };
  } catch {
    return deterministic;
  }
}
