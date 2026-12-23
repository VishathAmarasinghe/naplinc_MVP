import type { BaseMessage } from "@langchain/core/messages";
import type { DesignBlueprint } from "../../shared/contracts/designBlueprint.schema";
import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type { SemanticLayoutSpec } from "../../shared/contracts/semanticLayoutSpec.schema";
import type { UserBrief } from "../../shared/contracts/userBrief.schema";
import type { StrategyAgreementSection } from "../../shared/contracts/strategyAgreement.schema";
import type { StrategyWireframeDocument } from "../../shared/contracts/strategyAgreement.schema";

export type StrategySessionStatus = "active" | "locked" | "archived";

export type GatheredContext = {
  goal?: string;
  audience?: string;
  depth?: string;
  style?: string;
  assumptions?: string[];
  userNotes?: string[];
};

export type StrategySessionRecord = {
  sessionId: string;
  userBrief: UserBrief;
  intentRoute: IntentRoute | null;
  messages: BaseMessage[];
  gatheredContext: GatheredContext;
  draftBlueprint: DesignBlueprint | null;
  lockedBlueprint: DesignBlueprint | null;
  semanticSpec: SemanticLayoutSpec | null;
  status: StrategySessionStatus;
  assistantTextBuffer: string;
  agreementSections: StrategyAgreementSection[];
  wireframeDocument: StrategyWireframeDocument | null;
  createdAt: string;
  updatedAt: string;
};

export type StartStrategySessionInput = {
  topic?: string;
  message?: string;
  audience?: string;
  tone?: string;
  bullets?: string[];
  canvasPreset?: UserBrief["canvasPreset"];
};

/** Single SSE request: session + all chat turns + lock (+ optional compile). */
export type StrategyFullFlowInput = StartStrategySessionInput & {
  /** User messages in order (simulates full chat). At least one required. */
  messages: string[];
  /** If true and blueprint still draft after all turns, call finalize (default true). */
  autoFinalize?: boolean;
};
