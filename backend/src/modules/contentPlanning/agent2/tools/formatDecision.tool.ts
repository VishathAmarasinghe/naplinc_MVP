import type { FormatDecisionInput, FormatDecisionOutput } from "../contracts";
import type { Agent2Deps } from "../deps";
import { agent2SummaryModel, parseModelJson } from "../llm";
import { LINKEDIN_POST_FORMAT_TYPES, type LinkedInPostFormatType } from "../postPlan.schema";
import { AGENT2_FORMAT_DECISION_LLM_SYSTEM } from "../prompts";

function normalizeFormat(s: string | undefined): LinkedInPostFormatType | null {
  if (!s) return null;
  const u = s
    .trim()
    .toUpperCase()
    .replace(/-/g, "_")
    .replace(/\s+/g, "_");
  return (LINKEDIN_POST_FORMAT_TYPES as readonly string[]).includes(u)
    ? (u as LinkedInPostFormatType)
    : null;
}

function coerceFormat(x: string | undefined, allowed: LinkedInPostFormatType[]): LinkedInPostFormatType {
  const n = normalizeFormat(x);
  if (n && allowed.includes(n)) return n;
  if (allowed.includes("TEXT")) return "TEXT";
  return allowed[0] ?? "TEXT";
}

function ruleBased(input: FormatDecisionInput): FormatDecisionOutput | null {
  const allowedList = input.options?.allowed_formats ?? [...LINKEDIN_POST_FORMAT_TYPES];
  const allowed = new Set(allowedList);
  const blob = [
    input.post_seed.working_title,
    input.post_seed.angle,
    input.strategy_context.narrative_arc,
    input.audience,
  ]
    .map((x) => String(x || "").toLowerCase())
    .join(" ");

  let pick: LinkedInPostFormatType = "TEXT";
  let rationale = "Default narrative text post.";

  if (/\b(poll|survey|which option|vote)\b/.test(blob) && allowed.has("POLL")) {
    pick = "POLL";
    rationale = "Detected poll / survey-style intent.";
  } else if (
    /\b(which one|what would you|thoughts\?|agree or disagree)\b/.test(blob) &&
    allowed.has("QUESTION")
  ) {
    pick = "QUESTION";
    rationale = "Detected discussion / question-style intent.";
  } else if (
    /\b(carousel|slides|swipe|step \d|framework|playbook)\b/.test(blob) &&
    allowed.has("CAROUSEL")
  ) {
    pick = "CAROUSEL";
    rationale = "Detected carousel / multi-slide framing.";
  } else if (
    /\b(video|record a|film|native video|clip|60 seconds)\b/.test(blob) &&
    allowed.has("VIDEO")
  ) {
    pick = "VIDEO";
    rationale = "Detected native video intent.";
  } else if (
    /\b(infographic|diagram|screenshot|single image|visual metaphor)\b/.test(blob) &&
    allowed.has("IMAGE")
  ) {
    pick = "IMAGE";
    rationale = "Detected single-image / visual-first intent.";
  } else if (
    /\b(gallery|before and after|multi.image|collage|series of photos)\b/.test(blob) &&
    allowed.has("MULTI_IMAGE")
  ) {
    pick = "MULTI_IMAGE";
    rationale = "Detected multi-image story intent.";
  } else if (
    /\b(long.form|essay|editorial|deep dive|article)\b/.test(blob) &&
    allowed.has("ARTICLE")
  ) {
    pick = "ARTICLE";
    rationale = "Detected LinkedIn Article / long-form intent.";
  } else if (
    /\b(pdf|deck|slideshare|document upload|annual report)\b/.test(blob) &&
    allowed.has("DOCUMENT")
  ) {
    pick = "DOCUMENT";
    rationale = "Detected document / deck attachment intent.";
  }

  if (!allowed.has(pick)) pick = coerceFormat("TEXT", allowedList);

  return {
    recommended_type: pick,
    confidence: pick === "TEXT" ? "medium" : "high",
    rationale,
    secondary_options: [],
    hook_suggestion: input.post_seed.working_title?.slice(0, 120) ?? null,
  };
}

/**
 * Hybrid format picker (spec §3.12).
 */
export async function executeFormatDecision(
  input: FormatDecisionInput,
  deps: Pick<Agent2Deps, "llm">
): Promise<FormatDecisionOutput> {
  const allowedList = input.options?.allowed_formats ?? [...LINKEDIN_POST_FORMAT_TYPES];

  if (!input.options?.prefer_llm) {
    const r = ruleBased({ ...input, options: { ...input.options, allowed_formats: allowedList } });
    if (r) return r;
  }

  const sys = AGENT2_FORMAT_DECISION_LLM_SYSTEM;
  const user = JSON.stringify({
    allowed_formats: allowedList,
    ...input,
  }).slice(0, 12000);

  const res = await deps.llm.completeChat({
    model: agent2SummaryModel(),
    temperature: 0.2,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: sys },
      { role: "user", content: user },
    ],
  });

  const p = parseModelJson(res.content) as {
    recommended_type?: string;
    confidence?: string;
    rationale?: string;
    secondary_options?: { type?: string; rationale?: string }[];
    hook_suggestion?: string | null;
  };

  const t = coerceFormat(p.recommended_type, allowedList);

  const secondary: FormatDecisionOutput["secondary_options"] = Array.isArray(p.secondary_options)
    ? p.secondary_options
        .map((x) => ({
          type: coerceFormat(x?.type, allowedList),
          rationale: String(x?.rationale || ""),
        }))
        .filter((x) => allowedList.includes(x.type))
    : [];

  return {
    recommended_type: t,
    confidence:
      p.confidence === "high" || p.confidence === "medium" || p.confidence === "low"
        ? p.confidence
        : "medium",
    rationale: String(p.rationale || "").trim() || "Model suggestion",
    secondary_options: secondary,
    hook_suggestion: p.hook_suggestion ?? null,
  };
}
