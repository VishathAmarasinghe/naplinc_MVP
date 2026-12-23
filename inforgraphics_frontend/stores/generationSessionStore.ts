"use client";

import { nanoid } from "nanoid";
import { create } from "zustand";
import { streamAgentsV2Pipeline } from "@/lib/api/agentsV2Stream";
import type { AgentUiState } from "@/lib/agentsV2/buildAgentUiState";
import {
  appendReasoning,
  applyToolCallCompleted,
  applyToolCallStarted,
  buildAgentUiState,
} from "@/lib/agentsV2/buildAgentUiState";
import {
  buildSummaryText,
  deriveCotStepStatuses,
  reducePipelineEvent,
} from "@/lib/agentsV2/reducePipelineEvent";
import { applyPostDesign } from "@/lib/agentsV2/applyPostDesign";
import { applyContentPlanDesign } from "@/lib/agentsV2/applyContentPlanDesign";
import { applyHtmlLayoutActions } from "@/lib/agentsV2/applyHtmlLayoutActions";
import { persistProjectArtifacts } from "@/lib/agentsV2/persistProjectArtifacts";
import { syncDesignFromEventForHtml } from "@/lib/agentsV2/syncDesignForHtml";
import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";
import type { ContentPlan } from "@/types/infographic";
import type { PostDesignSpec } from "@/types/postDesign";
import type {
  AgentsV2StreamEvent,
  CompileTask,
  CotStepId,
  CotStepStatus,
  DesignPicks,
  IntentRoute,
  PartialSection,
  PipelinePhase,
  ToolCallState,
  UserBrief,
} from "@/types/agentsV2Events";
import {
  buildPipelineRunView,
  nextRunViews,
  snapshotToRunView,
  type PipelineRunView,
} from "@/lib/agentsV2/pipelineRunView";
type ValidationSummary = {
  status: "pending" | "running" | "passed" | "failed";
  errorCount?: number;
};

type RunSnapshot = {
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

type GenerationSessionState = {
  runId: string | null;
  phase: PipelinePhase;
  requestId: string | null;
  runError: string | null;
  topic: string | null;
  route: IntentRoute | null;
  sectionDrafts: Record<string, PartialSection>;
  designPicks: DesignPicks;
  compileTasks: Record<string, CompileTask>;
  zoneDrafts: Record<string, Record<string, unknown>>;
  blueprintReady: boolean;
  scaffoldReady: boolean;
  validationSummary: ValidationSummary;
  reasoningLog: string;
  toolCalls: Record<string, ToolCallState>;
  cotStepStatuses: Record<CotStepId, CotStepStatus>;
  summaryText: string;
  patchCount: number;
  activeBrief: UserBrief | null;
  contentPlan: ContentPlan | null;
  postDesign: PostDesignSpec | null;
  activeProjectId: string | null;
  runFinishedMeta: { usedFallback?: boolean; warning?: string };
  runSnapshots: Record<string, RunSnapshot>;
  runViews: Record<string, PipelineRunView>;

  getAgentUiState: () => AgentUiState;
  setActiveProjectId: (projectId: string | null) => void;
  initRunTracking: (brief: UserBrief, runId: string, options?: { projectId?: string }) => void;
  ingestStreamEvent: (runId: string, event: AgentsV2StreamEvent) => Promise<void>;
  startRun: (brief: UserBrief, options?: { projectId?: string }) => string;
  cancelRun: () => void;
};

let abortController: AbortController | null = null;
let eventChain: Promise<void> = Promise.resolve();

function initialCot(): Record<CotStepId, CotStepStatus> {
  return deriveCotStepStatuses("idle");
}

function mergeCot(
  current: Record<CotStepId, CotStepStatus>,
  patch?: Partial<Record<CotStepId, CotStepStatus>>
): Record<CotStepId, CotStepStatus> {
  if (!patch) return current;
  return { ...current, ...patch };
}

function snapshotFromState(state: GenerationSessionState): RunSnapshot {
  return {
    phase: state.phase,
    reasoningLog: state.reasoningLog,
    summaryText: state.summaryText,
    route: state.route,
    sectionDrafts: state.sectionDrafts,
    designPicks: state.designPicks,
    toolCalls: state.toolCalls,
    compileTasks: state.compileTasks,
    cotStepStatuses: state.cotStepStatuses,
    validationSummary: state.validationSummary,
    blueprintReady: state.blueprintReady,
  };
}

function saveRunSnapshot(
  set: (partial: Partial<GenerationSessionState>) => void,
  get: () => GenerationSessionState
) {
  const runId = get().runId;
  if (!runId) return;
  const snap = snapshotFromState(get());
  set({
    runSnapshots: {
      ...get().runSnapshots,
      [runId]: snap,
    },
    runViews: {
      ...get().runViews,
      [runId]: snapshotToRunView(snap),
    },
  });
}

function commitRunViews(
  set: (partial: Partial<GenerationSessionState>) => void,
  get: () => GenerationSessionState,
  runId: string
) {
  const state = get();
  const runViews = nextRunViews(state, state.runViews, runId);
  if (runViews !== state.runViews) {
    set({ runViews });
  }
}

function applyLayoutActions(
  actions: ReturnType<typeof reducePipelineEvent>["layoutActions"]
): void {
  applyHtmlLayoutActions(actions);
}

async function applyComposedDocumentToCanvas(
  html: string,
  css: string,
  get: () => GenerationSessionState,
  overrides?: {
    postDesign?: PostDesignSpec | null;
    contentPlan?: ContentPlan | null;
  }
): Promise<void> {
  const postDesign = overrides?.postDesign ?? get().postDesign;
  const contentPlan = overrides?.contentPlan ?? get().contentPlan;

  if (postDesign) {
    await applyPostDesign({
      document: { html, css },
      postDesign,
      contentPlan: contentPlan ?? undefined,
    });
    return;
  }

  useHtmlCanvasSessionStore.getState().applyComposedDocument({ html, css });
}

async function persistRunArtifacts(
  get: () => GenerationSessionState,
  document: { html: string; css: string }
): Promise<void> {
  const projectId = get().activeProjectId;
  if (!projectId) return;

  try {
    await persistProjectArtifacts(projectId, {
      contentPlan: get().contentPlan,
      postDesign: get().postDesign,
      composedDocument: document,
      title: get().contentPlan?.title,
    });
  } catch {
    /* persistence is best-effort */
  }
}

export const useGenerationSessionStore = create<GenerationSessionState>((set, get) => ({
  runId: null,
  phase: "idle",
  requestId: null,
  runError: null,
  topic: null,
  route: null,
  sectionDrafts: {},
  designPicks: {},
  compileTasks: {},
  zoneDrafts: {},
  blueprintReady: false,
  scaffoldReady: false,
  validationSummary: { status: "pending" },
  reasoningLog: "",
  toolCalls: {},
  cotStepStatuses: initialCot(),
  summaryText: "",
  patchCount: 0,
  activeBrief: null,
  contentPlan: null,
  postDesign: null,
  activeProjectId: null,
  runFinishedMeta: {},
  runSnapshots: {},
  runViews: {},

  setActiveProjectId: (projectId) => set({ activeProjectId: projectId }),

  getAgentUiState: () =>
    buildAgentUiState({
      phase: get().phase,
      reasoningLog: get().reasoningLog,
      summaryText: get().summaryText,
      route: get().route,
      sectionDrafts: get().sectionDrafts,
      designPicks: get().designPicks,
      toolCalls: get().toolCalls,
      compileTasks: get().compileTasks,
      validationSummary: get().validationSummary,
      cotStepStatuses: get().cotStepStatuses,
    }),

  cancelRun: () => {
    abortController?.abort();
    abortController = null;
    eventChain = Promise.resolve();
  },

  initRunTracking: (brief, runId, options) => {
    set({
      runId,
      phase: "strategy",
      requestId: null,
      runError: null,
      topic: brief.topic,
      route: null,
      sectionDrafts: {},
      designPicks: {},
      compileTasks: {},
      zoneDrafts: {},
      blueprintReady: false,
      scaffoldReady: false,
      validationSummary: { status: "pending" },
      reasoningLog: "",
      toolCalls: {},
      cotStepStatuses: deriveCotStepStatuses("strategy"),
      summaryText: "",
      patchCount: 0,
      activeBrief: brief,
      contentPlan: null,
      postDesign: null,
      activeProjectId: options?.projectId ?? get().activeProjectId,
      runFinishedMeta: {},
    });
    const initialView = buildPipelineRunView(get(), runId);
    if (initialView) {
      set({ runViews: { [runId]: initialView } });
    }
  },

  ingestStreamEvent: async (runId, event) => {
    if (get().runId !== runId) return;

    const { chatPatch, layoutActions, cotStepStatuses } = reducePipelineEvent(event);
    const statePatch: Partial<GenerationSessionState> = {};

    if (chatPatch.phase) statePatch.phase = chatPatch.phase;
    if (chatPatch.reasoningAppend) {
      statePatch.reasoningLog = appendReasoning(
        get().reasoningLog,
        chatPatch.reasoningAppend
      );
    }
    if (cotStepStatuses) {
      statePatch.cotStepStatuses = mergeCot(get().cotStepStatuses, cotStepStatuses);
    }
    statePatch.requestId = event.requestId;

    switch (event.type) {
      case "intent.routed":
        statePatch.route = event.route;
        break;

      case "blueprint.locked":
      case "strategy.ready_to_generate":
        statePatch.blueprintReady = true;
        break;

      case "content.planned":
        break;

      case "section.draft":
          statePatch.sectionDrafts = {
            ...get().sectionDrafts,
            [event.sectionId]: event.section,
          };
          break;

        case "handoff_complete":
          statePatch.contentPlan = event.contentPlan;
          await applyContentPlanDesign(event.contentPlan);
          useHtmlCanvasSessionStore.getState().applyComposedDocument({
            html: useHtmlCanvasSessionStore.getState().html,
            css: useHtmlCanvasSessionStore.getState().css,
            preset: event.contentPlan.canvasPreset,
            title: event.contentPlan.title,
          });
          break;

        case "post_design.ready":
          statePatch.postDesign = event.postDesign;
          break;

        case "composition.document.ready": {
          if (event.contentPlan) {
            statePatch.contentPlan = event.contentPlan;
          }
          if (event.postDesign) {
            statePatch.postDesign = event.postDesign;
          }
          await applyComposedDocumentToCanvas(event.html, event.css, get, {
            postDesign: event.postDesign ?? get().postDesign,
            contentPlan: event.contentPlan ?? get().contentPlan,
          });
          await persistRunArtifacts(get, {
            html: event.html,
            css: event.css,
          });
          statePatch.scaffoldReady = true;
          statePatch.summaryText = buildSummaryText({
            topic: get().topic,
            sectionCount:
              get().contentPlan?.sections.filter((s) => s.band === "body").length ??
              Object.keys(get().sectionDrafts).length,
            validationPassed: null,
          });
          statePatch.cotStepStatuses = deriveCotStepStatuses("done");
          if (Object.keys(statePatch).length > 0) {
            set(statePatch);
          }
          saveRunSnapshot(set, get);
          commitRunViews(set, get, runId);
          if (layoutActions.length > 0) {
            applyLayoutActions(layoutActions);
          }
          return;
        }

        case "design.palette_selected": {
          const picks = {
            ...get().designPicks,
            colorPresetId: event.colorPresetId,
            colorPresetName: event.colorPresetName,
          };
          statePatch.designPicks = picks;
          await syncDesignFromEventForHtml(event, picks);
          break;
        }

        case "design.font_selected": {
          const picks = {
            ...get().designPicks,
            fontComboId: event.fontComboId,
            fontComboLabel: event.fontComboLabel,
          };
          statePatch.designPicks = picks;
          await syncDesignFromEventForHtml(event, picks);
          break;
        }

        case "design.icons_suggested":
          statePatch.designPicks = {
            ...get().designPicks,
            iconPrefix: event.prefix,
            iconQuery: event.query,
            iconCount: event.count,
          };
          break;

        case "tool_call_started":
          statePatch.toolCalls = applyToolCallStarted(get().toolCalls, event);
          break;

        case "tool_call_completed":
          statePatch.toolCalls = applyToolCallCompleted(get().toolCalls, event);
          break;

        case "body.validation.completed":
          statePatch.validationSummary = event.ok
            ? { status: "passed" }
            : { status: "failed", errorCount: 1 };
          break;

        case "run_finished":
          statePatch.runFinishedMeta = {
            usedFallback: event.usedFallback,
            warning: event.warning,
          };
          statePatch.summaryText = buildSummaryText({
            topic: get().topic,
            sectionCount: Object.keys(get().sectionDrafts).length,
            validationPassed:
              get().validationSummary.status === "passed"
                ? true
                : get().validationSummary.status === "failed"
                  ? false
                  : null,
            usedFallback: event.usedFallback,
            warning: event.warning,
          });
          statePatch.cotStepStatuses = deriveCotStepStatuses("done");
          break;

        case "error":
          statePatch.runError = event.message;
          statePatch.phase = "error";
          statePatch.summaryText = `Something went wrong: ${event.message}`;
          break;

        default:
          break;
      }

      if (Object.keys(statePatch).length > 0) {
        set(statePatch);
      }

      commitRunViews(set, get, runId);

      if (layoutActions.length > 0) {
        applyLayoutActions(layoutActions);
      }
  },

  startRun: (brief: UserBrief, options?: { projectId?: string }) => {
    get().cancelRun();

    const runId = nanoid();
    const controller = new AbortController();
    abortController = controller;
    eventChain = Promise.resolve();

    get().initRunTracking(brief, runId, options);

    void (async () => {
      try {
        await streamAgentsV2Pipeline(brief, {
          signal: controller.signal,
          onEvent: (event) => {
            eventChain = eventChain.then(() => get().ingestStreamEvent(runId, event));
          },
          onError: (err) => {
            if (get().runId !== runId) return;
            set({
              phase: "error",
              runError: err.message,
              summaryText: `Something went wrong: ${err.message}`,
            });
            saveRunSnapshot(set, get);
          },
        });

        await eventChain;

        if (get().runId === runId && get().phase !== "error") {
          set({
            phase: "done",
            cotStepStatuses: deriveCotStepStatuses("done"),
          });
          saveRunSnapshot(set, get);
        }
      } catch {
        // onError already handled
      } finally {
        if (abortController === controller) {
          abortController = null;
        }
      }
    })();

    return runId;
  },
}));
