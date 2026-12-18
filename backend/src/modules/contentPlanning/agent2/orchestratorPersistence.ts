import type { ContentPlanningOrchestratorState } from "./contentPlanningOrchestrator.graph";

/**
 * Persists agent2 orchestrator outputs onto `ContentPlanRun` JSON columns.
 */
export async function persistAgent2OrchestratorRun(params: {
  runDelegate: {
    update: (args: {
      where: { id: string };
      data: Record<string, unknown>;
    }) => Promise<unknown>;
  };
  runId: string;
  state: ContentPlanningOrchestratorState;
  status: "COMPLETED" | "FAILED";
}) {
  const { state } = params;
  const issuePreview =
    Array.isArray(state.issues) && state.issues.length > 0
      ? state.issues.slice(-24).map((i) => ({
          stage: i.stage,
          severity: i.severity,
          code: i.code,
        }))
      : [];

  const normalized = {
    diaPhase: state.diaResult?.phase,
    diaPass: state.diaPass,
    documentModels: state.documentModels,
    knowledgeEmbeddingCount: state.knowledgeEmbeddingCount,
    routerTrace: state.routerTrace,
    orchestratorIssuesPreview: issuePreview,
    retrievedContextPreview:
      Array.isArray(state.retrievedContext) && state.retrievedContext.length > 0
        ? state.retrievedContext.slice(0, 5)
        : [],
  };

  const errorBlob = state.errors.join("\n").slice(0, 8000);

  await params.runDelegate.update({
    where: { id: params.runId },
    data: {
      normalized: normalized as object,
      strategy: state.strategy ? (state.strategy as object) : null,
      final: state.posts ? (state.posts as object) : null,
      status: params.status,
      errorMessage: errorBlob || null,
    },
  });
}
