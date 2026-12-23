import type {
  CompileTask,
  CotStepId,
  CotStepStatus,
  DesignPicks,
  IntentRoute,
  PartialSection,
  PipelinePhase,
  ToolCallState,
} from "@/types/agentsV2Events";

type ValidationSummary = {
  status: "pending" | "running" | "passed" | "failed";
  errorCount?: number;
};

export type PipelineRunView = {
  isActiveRun: boolean;
  phase: PipelinePhase;
  reasoningLog: string;
  summaryText: string;
  route: IntentRoute | null;
  sectionDrafts: Record<string, PartialSection>;
  designPicks: DesignPicks;
  toolCalls: Record<string, ToolCallState>;
  compileTasks: Record<string, CompileTask>;
  cotStepStatuses: Record<CotStepId, CotStepStatus>;
  validationSummary: ValidationSummary;
  blueprintReady: boolean;
};

export type PipelineRunViewSource = {
  runId: string | null;
  phase: PipelinePhase;
  reasoningLog: string;
  summaryText: string;
  route: IntentRoute | null;
  sectionDrafts: Record<string, PartialSection>;
  designPicks: DesignPicks;
  toolCalls: Record<string, ToolCallState>;
  compileTasks: Record<string, CompileTask>;
  cotStepStatuses: Record<CotStepId, CotStepStatus>;
  validationSummary: ValidationSummary;
  blueprintReady: boolean;
  runSnapshots: Record<
    string,
    Omit<PipelineRunView, "isActiveRun"> & {
      phase: PipelinePhase;
    }
  >;
};

function runViewFields(
  source: PipelineRunViewSource,
  isActiveRun: boolean
): PipelineRunView {
  return {
    isActiveRun,
    phase: source.phase,
    reasoningLog: source.reasoningLog,
    summaryText: source.summaryText,
    route: source.route,
    sectionDrafts: source.sectionDrafts,
    designPicks: source.designPicks,
    toolCalls: source.toolCalls,
    compileTasks: source.compileTasks,
    cotStepStatuses: source.cotStepStatuses,
    validationSummary: source.validationSummary,
    blueprintReady: source.blueprintReady,
  };
}

export function buildPipelineRunView(
  state: PipelineRunViewSource,
  runId: string
): PipelineRunView | null {
  if (state.runId === runId) {
    return runViewFields(state, true);
  }

  const snapshot = state.runSnapshots[runId];
  if (!snapshot) return null;

  return {
    isActiveRun: false,
    phase: snapshot.phase,
    reasoningLog: snapshot.reasoningLog,
    summaryText: snapshot.summaryText,
    route: snapshot.route,
    sectionDrafts: snapshot.sectionDrafts,
    designPicks: snapshot.designPicks,
    toolCalls: snapshot.toolCalls,
    compileTasks: snapshot.compileTasks,
    cotStepStatuses: snapshot.cotStepStatuses,
    validationSummary: snapshot.validationSummary,
    blueprintReady: snapshot.blueprintReady,
  };
}

function runViewsEqual(a: PipelineRunView, b: PipelineRunView): boolean {
  return (
    a.isActiveRun === b.isActiveRun &&
    a.phase === b.phase &&
    a.reasoningLog === b.reasoningLog &&
    a.summaryText === b.summaryText &&
    a.route === b.route &&
    a.sectionDrafts === b.sectionDrafts &&
    a.designPicks === b.designPicks &&
    a.toolCalls === b.toolCalls &&
    a.compileTasks === b.compileTasks &&
    a.cotStepStatuses === b.cotStepStatuses &&
    a.validationSummary === b.validationSummary &&
    a.blueprintReady === b.blueprintReady
  );
}

export function nextRunViews(
  state: PipelineRunViewSource,
  currentViews: Record<string, PipelineRunView>,
  runId: string | null
): Record<string, PipelineRunView> {
  if (!runId) return currentViews;

  const built = buildPipelineRunView(state, runId);
  if (!built) return currentViews;

  const prev = currentViews[runId];
  if (prev && runViewsEqual(prev, built)) {
    return currentViews;
  }

  return { ...currentViews, [runId]: built };
}

export function snapshotToRunView(
  snapshot: Omit<PipelineRunView, "isActiveRun"> & { phase: PipelinePhase }
): PipelineRunView {
  return { isActiveRun: false, ...snapshot };
}
