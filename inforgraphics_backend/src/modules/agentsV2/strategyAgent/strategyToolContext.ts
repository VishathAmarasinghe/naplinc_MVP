import type { UserBrief } from "../shared/contracts/userBrief.schema";
import type { IntentRoute } from "../shared/contracts/intentRoute.schema";
import type { BlueprintSection } from "../shared/contracts/designBlueprint.schema";
import type { DesignBlueprint } from "../shared/contracts/designBlueprint.schema";
import type {
  PartialSection,
  SemanticLayoutSpec,
} from "../shared/contracts/semanticLayoutSpec.schema";
import type { GatheredContext } from "./session/strategySession.types";
import type {
  StrategyAgreementSection,
  StrategyWireframeDocument,
} from "../shared/contracts/strategyAgreement.schema";
import type { AgentsV2StreamEvent } from "../shared/events/pipeline.events";

export type StrategyStreamEmitPayload = {
  [K in AgentsV2StreamEvent["type"]]: Omit<
    Extract<AgentsV2StreamEvent, { type: K }>,
    "requestId" | "timestamp"
  >;
}[AgentsV2StreamEvent["type"]];

export const MAX_FINALIZE_ATTEMPTS = 3;

export type StrategyToolContext = {
  requestId: string;
  userBrief: UserBrief;
  intentRoute: IntentRoute | null;
  designSeed: string;
  selectedColorPresetId: string | null;
  selectedColorPresetName: string | null;
  selectedFontComboId: string | null;
  selectedFontComboLabel: string | null;
  draftSections: Record<string, PartialSection>;
  draftBlueprintSections: Record<string, Partial<BlueprintSection> & { id: string }>;
  finalizedBlueprint: DesignBlueprint | null;
  finalizedSpec: SemanticLayoutSpec | null;
  sessionDraftBlueprint: DesignBlueprint | null;
  gatheredContext: GatheredContext;
  agreementSections: StrategyAgreementSection[];
  wireframeDocument: StrategyWireframeDocument | null;
  interviewMode: boolean;
  finalizeAttempts: number;
  /** Human turns in this session (includes current message). */
  userTurnCount: number;
  contextRecordCountThisTurn: number;
  wireframeEmittedThisTurn: boolean;
  emit: (event: StrategyStreamEmitPayload) => void;
};

export function createStrategyToolContext(params: {
  requestId: string;
  userBrief: UserBrief;
  intentRoute?: IntentRoute | null;
  interviewMode?: boolean;
  sessionDraftBlueprint?: DesignBlueprint | null;
  gatheredContext?: GatheredContext;
  agreementSections?: StrategyAgreementSection[];
  wireframeDocument?: StrategyWireframeDocument | null;
  userTurnCount?: number;
  emit: StrategyToolContext["emit"];
}): StrategyToolContext {
  return {
    requestId: params.requestId,
    userBrief: params.userBrief,
    intentRoute: params.intentRoute ?? null,
    designSeed: "default",
    selectedColorPresetId: null,
    selectedColorPresetName: null,
    selectedFontComboId: null,
    selectedFontComboLabel: null,
    draftSections: {},
    draftBlueprintSections: {},
    finalizedBlueprint: null,
    finalizedSpec: null,
    sessionDraftBlueprint: params.sessionDraftBlueprint ?? null,
    gatheredContext: params.gatheredContext ?? {},
    agreementSections: params.agreementSections ?? [],
    wireframeDocument: params.wireframeDocument ?? null,
    interviewMode: params.interviewMode ?? false,
    finalizeAttempts: 0,
    userTurnCount: params.userTurnCount ?? 1,
    contextRecordCountThisTurn: 0,
    wireframeEmittedThisTurn: false,
    emit: params.emit,
  };
}

export type StrategyAgentDeps = {
  toolContext: StrategyToolContext;
};

export function createStrategyAgentDeps(
  toolContext: StrategyToolContext
): StrategyAgentDeps {
  return { toolContext };
}
