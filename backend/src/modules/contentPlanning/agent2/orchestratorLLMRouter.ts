/**
 * LLM-assisted routing for the content-planning orchestrator (controller logic only).
 * Returns structured JSON; does not run document/strategy/content LLM agents.
 */
import { config } from "../../../shared/config";
import type { Agent2Deps } from "./deps";
import { parseModelJson } from "./llm";
import type { OrchestratorIssue } from "./orchestratorIssues";
import {
  blockingForPostStrategyRouter,
  buildDocumentPhaseRouterDigest,
  buildPostStrategyRouterDigest,
} from "./orchestratorIssues";

/** Minimal state slice for LLM routing (avoids circular imports with the graph module). */
export type OrchestratorRouterStateSlice = {
  diaResult?: { phase?: string };
  documentModels?: unknown[];
  knowledgeEmbeddingCount?: number;
  errors: string[];
  /** Structured issues (preferred over parsing `errors`). */
  issues?: OrchestratorIssue[];
  diaPass?: number;
  strategyPass?: number;
  strategy?: { content_pillars?: string[] };
};

export const ORCHESTRATOR_ROUTE_SCHEMA_HINT = `Respond with one JSON object only:
{"next":"strategy_planner"|"document_intelligence"|"content_generator"|"end","rationale":string}`;

export type OrchestratorRouteNext =
  | "strategy_planner"
  | "document_intelligence"
  | "content_generator"
  | "end";

export type OrchestratorLlmRouteResult = {
  next: OrchestratorRouteNext;
  rationale: string;
};

const MAX_BODY = 12_000;

function clampNext(x: string | undefined, allowed: Set<OrchestratorRouteNext>): OrchestratorRouteNext {
  if (x === "strategy_planner" || x === "document_intelligence" || x === "content_generator" || x === "end") {
    if (allowed.has(x)) return x;
  }
  return [...allowed][0] ?? "end";
}

/**
 * After document intelligence + ingestion readiness: retry DIA, go to strategy, or stop.
 */
export async function llmRouteAfterDocumentPhase(
  state: OrchestratorRouterStateSlice,
  deps: Agent2Deps,
  params: { maxDiaPasses: number }
): Promise<OrchestratorLlmRouteResult> {
  const allowed = new Set<OrchestratorRouteNext>(["strategy_planner", "document_intelligence", "end"]);
  const diaPass = state.diaPass ?? 0;
  const digest = buildDocumentPhaseRouterDigest(state, params.maxDiaPasses);
  const summary = {
    ...digest,
    legacy_error_snippet: state.errors.slice(-6),
  };

  const sys = `You route a LinkedIn content-planning workflow after the Document Intelligence step.
${ORCHESTRATOR_ROUTE_SCHEMA_HINT}

Policies:
- Prefer "strategy_planner" when DIA phase is "complete" OR when there is at least one document model with usable global_summary/themes OR when embedded chunks exist for retrieval.
- Degraded/partial source failures (e.g. one URL 404) are NOT reasons to stop if document_models_count > 0 OR knowledge_embedding_chunks > 0 or dia_phase is complete.
- Prefer "document_intelligence" to retry only if dia_pass < max_dia_passes AND blocking_count suggests a transient load failure (e.g. failed_empty_load) that might succeed on retry.
- Prefer "end" when blocking_count indicates unusable sources after retries, or dia_pass >= max_dia_passes with no usable models and no embeddings.
- Never choose "content_generator" here.`;

  const user = JSON.stringify(summary).slice(0, MAX_BODY);

  let raw: OrchestratorLlmRouteResult = {
    next: "strategy_planner",
    rationale: "default_forward",
  };

  try {
    const res = await deps.llm.completeChat({
      model: config.llm.smallModel,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: sys },
        { role: "user", content: user },
      ],
    });
    const p = parseModelJson(res.content) as { next?: string; rationale?: string };
    raw = {
      next: clampNext(p.next, allowed),
      rationale: String(p.rationale || "").trim() || "model_route",
    };
  } catch {
    raw = {
      next: state.diaResult?.phase === "complete" ? "strategy_planner" : "end",
      rationale: "router_llm_failed_fallback",
    };
  }

  if (diaPass >= params.maxDiaPasses && raw.next === "document_intelligence") {
    raw = { next: "strategy_planner", rationale: `${raw.rationale} (capped_dia_pass)` };
  }

  return raw;
}

/**
 * After strategy planner: continue to content, retry strategy, or stop.
 */
export async function llmRouteAfterStrategyPhase(
  state: OrchestratorRouterStateSlice,
  deps: Agent2Deps,
  params: { maxStrategyPasses: number }
): Promise<OrchestratorLlmRouteResult> {
  const allowed = new Set<OrchestratorRouteNext>(["content_generator", "strategy_planner", "end"]);
  const strategyPass = state.strategyPass ?? 0;
  const hasStrategy = !!state.strategy?.content_pillars?.length;
  const issues = state.issues ?? [];

  const blocking = blockingForPostStrategyRouter(issues, hasStrategy);

  /** Deterministic: valid strategy + no blocking issues that target post-strategy flow → always generate content. */
  if (hasStrategy && blocking.length === 0) {
    return {
      next: "content_generator",
      rationale:
        "guardrail: strategy present; DIA/ingestion warnings do not block content; proceeding to content_generator",
    };
  }

  const digest = buildPostStrategyRouterDigest(
    issues,
    hasStrategy,
    strategyPass,
    params.maxStrategyPasses
  );
  const summary = {
    ...digest,
    legacy_error_snippet: state.errors.slice(-6),
  };

  const sys = `You route after the Strategy Planner step.
${ORCHESTRATOR_ROUTE_SCHEMA_HINT}

Policies:
- Prefer "content_generator" when has_strategy is true and blocking_after_strategy_count is 0.
- Prefer "strategy_planner" retry only if strategy_pass < max_strategy_passes AND strategy is missing or clearly invalid (blocking_codes reference strategy).
- Prefer "end" if strategy_pass >= max_strategy_passes and strategy is still missing.
- Partial DIA source failures (degraded) must NOT justify "end" when has_strategy is true — that case is handled by guardrails; if you see this summary, strategy was invalid or retries are exhausted.
- Never choose "document_intelligence" here.`;

  const user = JSON.stringify(summary).slice(0, MAX_BODY);

  let raw: OrchestratorLlmRouteResult = {
    next: hasStrategy ? "content_generator" : "strategy_planner",
    rationale: "default_forward",
  };

  try {
    const res = await deps.llm.completeChat({
      model: config.llm.smallModel,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: sys },
        { role: "user", content: user },
      ],
    });
    const p = parseModelJson(res.content) as { next?: string; rationale?: string };
    raw = {
      next: clampNext(p.next, allowed),
      rationale: String(p.rationale || "").trim() || "model_route",
    };
  } catch {
    raw = {
      next: hasStrategy ? "content_generator" : "end",
      rationale: "router_llm_failed_fallback",
    };
  }

  if (!hasStrategy && raw.next === "content_generator") {
    raw = {
      next: strategyPass < params.maxStrategyPasses ? "strategy_planner" : "end",
      rationale: "no_strategy_block",
    };
  }

  if (strategyPass >= params.maxStrategyPasses && raw.next === "strategy_planner") {
    raw = { next: hasStrategy ? "content_generator" : "end", rationale: `${raw.rationale} (capped_strategy_pass)` };
  }

  if (hasStrategy && blocking.length === 0 && raw.next === "end") {
    raw = {
      next: "content_generator",
      rationale: `${raw.rationale} (override_end_when_strategy_ready)`,
    };
  }

  return raw;
}
