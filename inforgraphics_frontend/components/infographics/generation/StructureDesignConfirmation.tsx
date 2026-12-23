"use client";

import type { ToolUIPart } from "ai";
import { CheckIcon, Loader2Icon, XIcon } from "lucide-react";
import {
  Confirmation,
  ConfirmationAccepted,
  ConfirmationAction,
  ConfirmationActions,
  ConfirmationRejected,
  ConfirmationRequest,
  ConfirmationTitle,
} from "@/components/ai/confirmation";
import { Button } from "~/components/ui/button";
import { useStrategySessionStore } from "@/stores/strategySessionStore";

type StructureDesignConfirmationProps = {
  turnId: string;
  isStreaming: boolean;
  onApprove: () => void;
  onReconfigure: () => void;
  onRetryDesign?: () => void;
};

type ConfirmationState = ToolUIPart["state"] | "approval-requested" | "approval-responded";

function AcceptedStatusMessage({
  phase,
  errorMessage,
}: {
  phase: "design" | "done" | "error" | "idle" | "interview";
  errorMessage: string | null;
}) {
  if (phase === "design") {
    return (
      <>
        <Loader2Icon className="size-4 animate-spin text-primary" />
        <span>Structure approved — designing your infographic now…</span>
      </>
    );
  }

  if (phase === "done") {
    return (
      <>
        <CheckIcon className="size-4 text-green-600 dark:text-green-400" />
        <span>Design complete — styled layout is on the canvas.</span>
      </>
    );
  }

  if (phase === "error" && errorMessage) {
    return (
      <>
        <XIcon className="size-4 text-destructive" />
        <span>Design failed: {errorMessage}</span>
      </>
    );
  }

  return (
    <>
      <Loader2Icon className="size-4 animate-spin text-primary" />
      <span>Structure approved — starting design…</span>
    </>
  );
}

export function StructureDesignConfirmation({
  turnId,
  isStreaming,
  onApprove,
  onReconfigure,
  onRetryDesign,
}: StructureDesignConfirmationProps) {
  const pendingTurnId = useStrategySessionStore((s) => s.pendingWireframeTurnId);
  const latestWireframeTurnId = useStrategySessionStore((s) => s.latestWireframeTurnId);
  const approval = useStrategySessionStore((s) => s.structureApprovalByTurn[turnId]);
  const strategyPhase = useStrategySessionStore((s) => s.phase);
  const interviewError = useStrategySessionStore((s) => s.interviewError);

  if (latestWireframeTurnId !== turnId) {
    return null;
  }

  const isApproved = Boolean(approval?.approved);
  const isPending =
    pendingTurnId === turnId && !isApproved && !isStreaming && strategyPhase !== "design";
  const hasDecision = isApproved || approval?.approved === false;

  if (!isPending && !hasDecision) {
    return null;
  }

  const state: ConfirmationState = isPending
    ? "approval-requested"
    : "approval-responded";

  const showRetry = isApproved && strategyPhase === "error" && onRetryDesign;

  return (
    <Confirmation
      approval={
        approval ?? {
          id: turnId,
        }
      }
      state={state as ToolUIPart["state"]}
    >
      <ConfirmationTitle>
        <ConfirmationRequest>
          Use this structure for the infographic design, or tell me what to change.
        </ConfirmationRequest>
        <ConfirmationAccepted>
          <AcceptedStatusMessage phase={strategyPhase} errorMessage={interviewError} />
        </ConfirmationAccepted>
        <ConfirmationRejected>
          <XIcon className="size-4 text-destructive" />
          <span>Reconfigure — describe the changes you want below.</span>
        </ConfirmationRejected>
      </ConfirmationTitle>
      {isPending ? (
        <ConfirmationActions>
          <ConfirmationAction onClick={onReconfigure} variant="outline">
            Reconfigure
          </ConfirmationAction>
          <ConfirmationAction onClick={onApprove} variant="default">
            Use this design
          </ConfirmationAction>
        </ConfirmationActions>
      ) : null}
      {showRetry ? (
        <div className="flex items-center justify-end gap-2 self-end">
          <Button
            className="h-8 px-3 text-sm"
            type="button"
            variant="default"
            onClick={onRetryDesign}
          >
            Retry design
          </Button>
        </div>
      ) : null}
    </Confirmation>
  );
}
