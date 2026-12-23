"use client";

import { nanoid } from "nanoid";
import { create } from "zustand";
import { applyDesignDocument } from "@/lib/agentsV2/applyDesignDocument";
import { applyStrategyWireframeDocument } from "@/lib/agentsV2/applyStrategyWireframe";
import {
  startStrategySession,
  streamApproveAndDesign,
  streamStrategySessionDesign,
  streamStrategySessionMessage,
} from "@/lib/api/strategySessionStream";
import { streamAgentsV2Pipeline } from "@/lib/api/agentsV2Stream";
import type {
  AgentsV2StreamEvent,
  StrategyAgreementSection,
  UserBrief,
} from "@/types/agentsV2Events";

export type StrategyChatPhase =
  | "idle"
  | "interview"
  | "design"
  | "done"
  | "error";

type StrategySessionState = {
  sessionId: string | null;
  phase: StrategyChatPhase;
  blueprintLocked: boolean;
  topic: string | null;
  activeBrief: UserBrief | null;
  draftBlueprint: Record<string, unknown> | null;
  agreementSections: StrategyAgreementSection[];
  agreementSectionsByTurn: Record<string, StrategyAgreementSection[]>;
  wireframeTitle: string | null;
  wireframeTitleByTurn: Record<string, string | null>;
  pendingWireframeTurnId: string | null;
  latestWireframeTurnId: string | null;
  structureApprovalByTurn: Record<string, { id: string; approved: boolean }>;
  reconfigureRequested: boolean;
  interviewError: string | null;
  assistantDeltas: Record<string, string>;
  reasoningDeltas: Record<string, string>;
  streamingTurnId: string | null;
  designTurnId: string | null;
  turnCounter: number;

  resetSession: () => void;
  sendInterviewMessage: (
    brief: UserBrief,
    message: string,
    options?: {
      onPipelineEvent?: (event: AgentsV2StreamEvent) => void | Promise<void>;
      onTurnComplete?: () => void;
      projectId?: string;
    }
  ) => string;
  startApproveAndDesign: (
    structureTurnId: string,
    options?: {
      onPipelineEvent?: (event: AgentsV2StreamEvent) => void | Promise<void>;
      onComplete?: () => void;
    }
  ) => string | null;
  cancelSession: () => void;
  approveStructure: (turnId: string) => void;
  requestStructureReconfigure: (turnId: string) => void;
  clearReconfigureRequested: () => void;
};

let abortController: AbortController | null = null;
let eventChain: Promise<void> = Promise.resolve();

function applyWireframeEvent(
  event: Extract<AgentsV2StreamEvent, { type: "strategy.wireframe.ready" }>,
  turnId: string,
  set: (
    partial:
      | Partial<StrategySessionState>
      | ((state: StrategySessionState) => Partial<StrategySessionState>)
  ) => void,
  get: () => StrategySessionState
): void {
  set({
    agreementSections: event.sections,
    agreementSectionsByTurn: {
      ...get().agreementSectionsByTurn,
      [turnId]: event.sections,
    },
    wireframeTitle: event.title ?? get().wireframeTitle,
    wireframeTitleByTurn: {
      ...get().wireframeTitleByTurn,
      [turnId]: event.title ?? null,
    },
    pendingWireframeTurnId: turnId,
    latestWireframeTurnId: turnId,
  });

  queueMicrotask(() => {
    applyStrategyWireframeDocument({
      html: event.html,
      css: event.css,
      title: event.title,
    });
  });
}

export const useStrategySessionStore = create<StrategySessionState>((set, get) => ({
  sessionId: null,
  phase: "idle",
  blueprintLocked: false,
  topic: null,
  activeBrief: null,
  draftBlueprint: null,
  agreementSections: [],
  agreementSectionsByTurn: {},
  wireframeTitle: null,
  wireframeTitleByTurn: {},
  pendingWireframeTurnId: null,
  latestWireframeTurnId: null,
  structureApprovalByTurn: {},
  reconfigureRequested: false,
  interviewError: null,
  assistantDeltas: {},
  reasoningDeltas: {},
  streamingTurnId: null,
  designTurnId: null,
  turnCounter: 0,

  resetSession: () => {
    get().cancelSession();
    set({
      sessionId: null,
      phase: "idle",
      blueprintLocked: false,
      topic: null,
      activeBrief: null,
      draftBlueprint: null,
      agreementSections: [],
      agreementSectionsByTurn: {},
      wireframeTitle: null,
      wireframeTitleByTurn: {},
      pendingWireframeTurnId: null,
      latestWireframeTurnId: null,
      structureApprovalByTurn: {},
      reconfigureRequested: false,
      interviewError: null,
      assistantDeltas: {},
      reasoningDeltas: {},
      streamingTurnId: null,
      designTurnId: null,
      turnCounter: 0,
    });
  },

  cancelSession: () => {
    abortController?.abort();
    abortController = null;
    eventChain = Promise.resolve();
  },

  approveStructure: (turnId) => {
    set((state) => ({
      structureApprovalByTurn: {
        ...state.structureApprovalByTurn,
        [turnId]: { id: turnId, approved: true },
      },
      pendingWireframeTurnId:
        state.pendingWireframeTurnId === turnId ? null : state.pendingWireframeTurnId,
      reconfigureRequested: false,
    }));
  },

  requestStructureReconfigure: (turnId) => {
    set((state) => ({
      structureApprovalByTurn: {
        ...state.structureApprovalByTurn,
        [turnId]: { id: turnId, approved: false },
      },
      pendingWireframeTurnId:
        state.pendingWireframeTurnId === turnId ? null : state.pendingWireframeTurnId,
      reconfigureRequested: true,
    }));
  },

  clearReconfigureRequested: () => {
    set({ reconfigureRequested: false });
  },

  startApproveAndDesign: (structureTurnId, options) => {
    const sessionId = get().sessionId;
    if (!sessionId) return null;

    const sessionAlreadyLocked = get().blueprintLocked;

    get().cancelSession();
    get().approveStructure(structureTurnId);

    const designTurnId = nanoid();
    const controller = new AbortController();
    abortController = controller;
    eventChain = Promise.resolve();

    set({
      phase: "design",
      designTurnId,
      streamingTurnId: designTurnId,
      interviewError: null,
      assistantDeltas: {
        ...get().assistantDeltas,
        [designTurnId]: "",
      },
      reasoningDeltas: {
        ...get().reasoningDeltas,
        [designTurnId]: "",
      },
    });

    const appendDesignText = (
      field: "assistantDeltas" | "reasoningDeltas",
      chunk: string | undefined
    ) => {
      if (!chunk) return;
      set((state) => ({
        [field]: {
          ...state[field],
          [designTurnId]: (state[field][designTurnId] ?? "") + chunk,
        },
      }));
    };

    const processDesignEvent = (event: AgentsV2StreamEvent) => {
      queueMicrotask(() => {
        if (event.type === "reasoning_delta") {
          const chunk = event.text ?? "";
          if (!/\.canvas\s*\{|:root\s*\{|@media|<\/style>/i.test(chunk)) {
            appendDesignText("reasoningDeltas", chunk);
          }
        } else if (event.type === "assistant_delta") {
          const chunk = event.text ?? "";
          if (!/[:{]|<!DOCTYPE|<style|\.canvas\s*\{/i.test(chunk)) {
            appendDesignText("assistantDeltas", chunk);
          }
        } else if (
          event.type === "blueprint.locked" ||
          event.type === "strategy.ready_to_generate"
        ) {
          set({ blueprintLocked: true, draftBlueprint: event.blueprint });
        } else if (event.type === "composition.document.ready") {
          queueMicrotask(() => {
            applyDesignDocument({
              html: event.html,
              css: event.css,
              title: get().wireframeTitle ?? get().topic ?? undefined,
              preset: get().activeBrief?.canvasPreset ?? undefined,
            });
          });
        } else if (event.type === "design.creation.complete") {
          set({ streamingTurnId: null });
        } else if (event.type === "run_finished") {
          set({ phase: "done", streamingTurnId: null });
        } else if (event.type === "error") {
          set({ phase: "error", interviewError: event.message, streamingTurnId: null });
        }
      });
    };

    void (async () => {
      try {
        const streamDesign = sessionAlreadyLocked
          ? streamStrategySessionDesign
          : streamApproveAndDesign;

        await streamDesign(sessionId, {
          signal: controller.signal,
          onEvent: (event) => {
            processDesignEvent(event);
            eventChain = eventChain.then(async () => {
              await options?.onPipelineEvent?.(event);
            });
          },
          onError: (err) => {
            set({
              phase: "error",
              interviewError: err.message,
              streamingTurnId: null,
            });
          },
        });

        await eventChain;
        options?.onComplete?.();

        if (get().phase === "design") {
          set({ phase: "done", streamingTurnId: null });
        }
      } catch {
        set({ streamingTurnId: null });
      } finally {
        if (abortController === controller) {
          abortController = null;
        }
      }
    })();

    return designTurnId;
  },

  sendInterviewMessage: (brief, message, options) => {
    get().cancelSession();

    const turnId = nanoid();
    const controller = new AbortController();
    abortController = controller;
    eventChain = Promise.resolve();

    set({
      phase: "interview",
      activeBrief: brief,
      topic: brief.topic,
      interviewError: null,
      designTurnId: null,
      assistantDeltas: { ...get().assistantDeltas, [turnId]: "" },
      reasoningDeltas: { ...get().reasoningDeltas, [turnId]: "" },
      streamingTurnId: turnId,
      turnCounter: get().turnCounter + 1,
    });

    const appendTurnText = (
      field: "assistantDeltas" | "reasoningDeltas",
      chunk: string | undefined
    ) => {
      if (!chunk) return;
      set((state) => ({
        [field]: {
          ...state[field],
          [turnId]: (state[field][turnId] ?? "") + chunk,
        },
      }));
    };

    const processInterviewEvent = (event: AgentsV2StreamEvent) => {
      queueMicrotask(() => {
        if (event.type === "reasoning_delta") {
          appendTurnText("reasoningDeltas", event.text);
        } else if (event.type === "assistant_delta") {
          appendTurnText("assistantDeltas", event.text);
        } else if (event.type === "strategy.turn.complete") {
          set((state) => {
            const streamed = (state.assistantDeltas[turnId] ?? "").trim();
            const finalText = event.assistantText?.trim() ?? "";
            const answer = streamed || finalText;
            return {
              assistantDeltas: {
                ...state.assistantDeltas,
                [turnId]: answer,
              },
              streamingTurnId: null,
            };
          });
        } else if (event.type === "strategy.wireframe.ready") {
          applyWireframeEvent(event, turnId, set, get);
        } else if (event.type === "blueprint.updated") {
          set({ draftBlueprint: event.blueprint });
        } else if (
          event.type === "blueprint.locked" ||
          event.type === "strategy.ready_to_generate"
        ) {
          set({ blueprintLocked: true, draftBlueprint: event.blueprint });
        } else if (event.type === "error") {
          set({ phase: "error", interviewError: event.message });
        }
      });
    };

    void (async () => {
      try {
        let sessionId = get().sessionId;
        if (!sessionId) {
          const started = await startStrategySession({
            topic: brief.topic,
            message,
            audience: brief.audience,
            tone: brief.tone,
            bullets: brief.bullets,
            canvasPreset: brief.canvasPreset,
          });
          sessionId = started.sessionId;
          set({ sessionId, topic: started.topic });
        }

        await streamStrategySessionMessage(sessionId, message, {
          signal: controller.signal,
          onEvent: (event) => {
            processInterviewEvent(event);
            eventChain = eventChain.then(() =>
              options?.onPipelineEvent?.(event) ?? Promise.resolve()
            );
          },
          onError: (err) => {
            set({ phase: "error", interviewError: err.message });
          },
        });

        await eventChain;
        options?.onTurnComplete?.();

        if (get().phase === "interview") {
          set({ phase: "idle", streamingTurnId: null });
        }
      } catch {
        set({ streamingTurnId: null });
      } finally {
        if (abortController === controller) {
          abortController = null;
        }
      }
    })();

    return turnId;
  },
}));

/** Legacy direct pipeline (no interview). */
export function streamPipelineOnly(
  brief: UserBrief,
  handlers: {
    signal?: AbortSignal;
    onEvent: (event: AgentsV2StreamEvent) => void | Promise<void>;
    onError?: (error: Error) => void;
    onDone?: () => void;
  }
): Promise<void> {
  return streamAgentsV2Pipeline(brief, handlers);
}
