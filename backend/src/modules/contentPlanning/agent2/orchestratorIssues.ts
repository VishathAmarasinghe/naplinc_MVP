/**
 * Structured orchestrator health signals for routing (severity + stage).
 * Legacy `errors: string[]` is derived from issues for logs/SSE/back-compat.
 */
import { randomUUID } from "crypto";

export type OrchestratorIssueStage = "dia" | "ingestion" | "strategy" | "content" | "router";

export type OrchestratorIssueSeverity = "blocking" | "degraded" | "info";

export type OrchestratorIssue = {
  id: string;
  stage: OrchestratorIssueStage;
  severity: OrchestratorIssueSeverity;
  code: string;
  message: string;
};

export function createIssue(
  partial: Omit<OrchestratorIssue, "id">
): OrchestratorIssue {
  return { ...partial, id: randomUUID() };
}

/** Same prefixes as previous string-only `errors`concatenation. */
export function issueToLegacyErrorString(i: OrchestratorIssue): string {
  const prefix =
    i.stage === "dia"
      ? "document_intelligence"
      : i.stage === "ingestion"
        ? "ingestion_readiness"
        : i.stage === "strategy"
          ? "strategy_planner"
          : i.stage === "content"
            ? "content_generator"
            : "orchestrator";
  return `${prefix}: ${i.message}`;
}

export function issuesToLegacyErrorStrings(issues: OrchestratorIssue[]): string[] {
  return issues.map(issueToLegacyErrorString);
}

/**
 * Per-line DIA pipeline error from `DocumentIntelligenceResult.errors`
 * (e.g. "url:0:https://...: FETCH_FAILED ...").
 */
export function classifyDiaPipelineErrorLine(errorLine: string): OrchestratorIssue {
  const msg = errorLine.trim();
  const lower = msg.toLowerCase();
  const looksLikeSourceFetch =
    /fetch_failed|failed to fetch|http\s*404|\b404\b|not found|timeout|econnrefused|enotfound/i.test(
      lower
    );
  if (looksLikeSourceFetch) {
    return createIssue({
      stage: "dia",
      severity: "degraded",
      code: "SOURCE_FETCH_FAILED",
      message: msg,
    });
  }
  return createIssue({
    stage: "dia",
    severity: "degraded",
    code: "DIA_PIPELINE_WARNING",
    message: msg,
  });
}

export function createDiaPhaseIssue(phase: string): OrchestratorIssue {
  const blocking = phase === "failed_empty_load";
  return createIssue({
    stage: "dia",
    severity: blocking ? "blocking" : "degraded",
    code: "DIA_PHASE_NOT_COMPLETE",
    message: `phase=${phase}`,
  });
}

/**
 * Blocking issues that should influence post-strategy routing.
 * DIA/ingestion degraded (partial sources) must not skip content when strategy exists.
 * Stale strategy-missing from an earlier retry is ignored when `hasStrategy` is true.
 */
export function blockingForPostStrategyRouter(
  issues: OrchestratorIssue[],
  hasStrategy: boolean
): OrchestratorIssue[] {
  return issues.filter((i) => {
    if (i.severity !== "blocking") return false;
    if (i.stage === "dia" || i.stage === "ingestion") return false;
    if (i.stage === "strategy") {
      if (hasStrategy && i.code === "STRATEGY_SUBMIT_MISSING") return false;
      return !hasStrategy;
    }
    if (i.stage === "content" || i.stage === "router") return true;
    return false;
  });
}

export type OrchestratorRouterDigest = {
  has_strategy: boolean;
  strategy_pass: number;
  max_strategy_passes: number;
  blocking_after_strategy_count: number;
  blocking_codes_after_strategy: string[];
  degraded_count: number;
  /** Sample of recent issue summaries for the LLM (not raw stacks). */
  issue_summaries: Array<{ stage: string; severity: string; code: string }>;
};

export function buildPostStrategyRouterDigest(
  issues: OrchestratorIssue[],
  hasStrategy: boolean,
  strategyPass: number,
  maxStrategyPasses: number
): OrchestratorRouterDigest {
  const blocking = blockingForPostStrategyRouter(issues, hasStrategy);
  const degraded = issues.filter((i) => i.severity === "degraded");
  const summaries = issues.slice(-16).map((i) => ({
    stage: i.stage,
    severity: i.severity,
    code: i.code,
  }));
  return {
    has_strategy: hasStrategy,
    strategy_pass: strategyPass,
    max_strategy_passes: maxStrategyPasses,
    blocking_after_strategy_count: blocking.length,
    blocking_codes_after_strategy: [...new Set(blocking.map((i) => i.code))],
    degraded_count: degraded.length,
    issue_summaries: summaries,
  };
}

export type OrchestratorDocumentPhaseDigest = {
  dia_phase?: string;
  dia_pass: number;
  max_dia_passes: number;
  document_models_count: number;
  knowledge_embedding_chunks: number;
  blocking_count: number;
  degraded_count: number;
  issue_summaries: Array<{ stage: string; severity: string; code: string }>;
};

export function blockingForDocumentPhaseRouter(issues: OrchestratorIssue[]): OrchestratorIssue[] {
  return issues.filter((i) => i.severity === "blocking" && (i.stage === "dia" || i.stage === "ingestion"));
}

export function buildDocumentPhaseRouterDigest(
  state: {
    diaResult?: { phase?: string };
    documentModels?: unknown[];
    knowledgeEmbeddingCount?: number;
    diaPass?: number;
    issues?: OrchestratorIssue[];
  },
  maxDiaPasses: number
): OrchestratorDocumentPhaseDigest {
  const issues = state.issues ?? [];
  const blocking = blockingForDocumentPhaseRouter(issues);
  const degraded = issues.filter((i) => i.severity === "degraded");
  return {
    dia_phase: state.diaResult?.phase,
    dia_pass: state.diaPass ?? 0,
    max_dia_passes: maxDiaPasses,
    document_models_count: state.documentModels?.length ?? 0,
    knowledge_embedding_chunks: state.knowledgeEmbeddingCount ?? 0,
    blocking_count: blocking.length,
    degraded_count: degraded.length,
    issue_summaries: issues.slice(-16).map((i) => ({
      stage: i.stage,
      severity: i.severity,
      code: i.code,
    })),
  };
}
